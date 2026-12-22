package main

import (
	"bytes"
	"encoding/binary"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestMobileScopePrivateWifi(t *testing.T) {
	oldIP, oldNet := localWiFiIP, localWiFiNetwork
	defer func() { localWiFiIP, localWiFiNetwork = oldIP, oldNet }()
	ip, nw, err := net.ParseCIDR("192.168.10.7/24")
	if err != nil {
		t.Fatal(err)
	}
	localWiFiIP, localWiFiNetwork = ip.To4(), nw
	if !allowedLANPeer(&net.UDPAddr{IP: net.ParseIP("192.168.10.8"), Port: 12345}) {
		t.Fatal("same Wi-Fi subnet rejected")
	}
	for _, foreign := range []string{"192.168.11.8", "203.0.113.8", "100.64.0.8", "127.0.0.1"} {
		if allowedLANPeer(&net.UDPAddr{IP: net.ParseIP(foreign), Port: 12345}) {
			t.Fatalf("foreign allowed: %s", foreign)
		}
	}
	cands, err := localCandidates(12345, "test")
	if err != nil || len(cands) != 1 || !bytes.Contains([]byte(cands[0]), []byte("192.168.10.7 12345")) {
		t.Fatalf("candidates: %v %v", cands, err)
	}
}

type fakeTransferConn struct {
	in  [][]byte
	out [][]byte
}

func (f *fakeTransferConn) ReadPacket() ([]byte, error) {
	if len(f.in) == 0 {
		return nil, io.EOF
	}
	b := f.in[0]
	f.in = f.in[1:]
	return b, nil
}
func (f *fakeTransferConn) Write(b []byte) (int, error) {
	f.out = append(f.out, append([]byte(nil), b...))
	return len(b), nil
}
func (f *fakeTransferConn) Close() error { return nil }
func appendFrame(t *testing.T, f *fakeTransferConn, id uint32, payload []byte, compressed bool) {
	t.Helper()
	b, err := encodeBatch([]frame{{id, payload}}, compressed)
	if err != nil {
		t.Fatal(err)
	}
	f.in = append(f.in, b)
}
func TestSyntheticFullTransfer(t *testing.T) {
	for _, protocol := range []uint32{2225, 2259} {
		t.Run(fmt.Sprint(protocol), func(t *testing.T) {
			log := slog.New(slog.NewTextHandler(io.Discard, nil))
			f := new(fakeTransferConn)
			p := make([]byte, 4)
			binary.BigEndian.PutUint32(p, protocol)
			appendFrame(t, f, idRequestNetworkSettings, p, false)
			appendFrame(t, f, idLogin, []byte{}, true)
			appendFrame(t, f, idResourcePackClientResponse, []byte{2}, true)
			appendFrame(t, f, idResourcePackClientResponse, []byte{3}, true)
			appendFrame(t, f, idRequestChunkRadius, []byte{1}, true)
			appendFrame(t, f, idSetLocalPlayerAsInitialised, []byte{0}, true)
			if err := serveTransfer(f, "example.org", 19133, log, false); err != nil {
				t.Fatal(err)
			}
			n := 0
			for i, b := range f.out {
				frames, err := decodeBatch(b, i != 0)
				if err != nil {
					t.Fatal(err)
				}
				for _, p := range frames {
					if p.id == idTransfer {
						n++
						if !bytes.Equal(p.payload, transferPayload("example.org", 19133, protocol)) {
							t.Fatalf("invalid Transfer payload %x", p.payload)
						}
					}
				}
			}
			if n != 1 {
				t.Fatalf("Transfer count %d", n)
			}
		})
	}
}
func TestRejectEarlyTransferAndUnknownProtocol(t *testing.T) {
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	f := new(fakeTransferConn)
	appendFrame(t, f, idSetLocalPlayerAsInitialised, nil, false)
	if err := serveTransfer(f, "example.org", 19133, log, false); err == nil || len(f.out) != 0 {
		t.Fatal("early transfer accepted")
	}
	g := new(fakeTransferConn)
	p := make([]byte, 4)
	binary.BigEndian.PutUint32(p, 9999)
	appendFrame(t, g, idRequestNetworkSettings, p, false)
	if err := serveTransfer(g, "example.org", 19133, log, false); err == nil || len(g.out) != 0 {
		t.Fatal("unknown protocol accepted")
	}
}

func TestResolvedProbeRetainsHostAndDoesNotRedirect(t *testing.T) {
	calls := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		if !strings.HasPrefix(r.Host, "test.invalid:") {
			t.Errorf("Host header not retained: %s", r.Host)
		}
		if r.URL.Path == "/redirect" {
			http.Redirect(w, r, "/v1/join", http.StatusFound)
			return
		}
		_, _ = w.Write([]byte(`{"name":"Test","protocol":2259,"version":"1.26.70","level":"SURVIVAL","players":0,"maxPlayers":2,"gameType":0}`))
	}))
	defer server.Close()
	nameURL := strings.Replace(server.URL, "127.0.0.1", "test.invalid", 1)
	info, err := fetchInfoResolved(nameURL+"/v1/join", "127.0.0.1")
	if err != nil || info.Protocol != 2259 {
		t.Fatalf("probe: %v %v", info, err)
	}
	if _, err = fetchInfoResolved(nameURL+"/redirect", "127.0.0.1"); err == nil {
		t.Fatal("redirect accepted")
	}
	if calls != 2 {
		t.Fatalf("redirect was followed, calls %d", calls)
	}
}
