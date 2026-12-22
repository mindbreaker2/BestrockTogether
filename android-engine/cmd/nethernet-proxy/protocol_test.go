package main

import (
	"bytes"
	"testing"
)

func TestPayloadsFollowClientProtocol(t *testing.T) {
	full := len(tplNetworkSettings)
	for _, old := range []uint32{0, 2225} {
		if got := networkSettingsPayload(old); !bytes.Equal(got, tplNetworkSettings[:full-1]) {
			t.Errorf("protocol %d: NetworkSettings = %x", old, got)
		}
	}
	if got := networkSettingsPayload(protocol2670); !bytes.Equal(got, tplNetworkSettings) {
		t.Errorf("NetworkSettings = %x", got)
	}
	oldTransfer := transferPayload("example.com", 19132, 2225)
	if got, want := transferPayload("example.com", 19132, protocol2670), append(append([]byte(nil), oldTransfer...), 0); !bytes.Equal(got, want) {
		t.Errorf("Transfer = %x, want %x", got, want)
	}
}
