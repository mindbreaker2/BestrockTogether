package main

import (
	"net"
	"testing"
	"time"
)

func TestReliableRoundTrip(t *testing.T) {
	sealed := buildReliable(111, 222, 7, 3, "CONNECTREQUEST 5 hello world")
	pk, err := openPacket(sealed)
	if err != nil {
		t.Fatal(err)
	}
	want := discoveryPacket{kind: pktMessage, sender: 111, version: discoveryVersion, recipient: 222,
		data: "CONNECTREQUEST 5 hello world", reliable: true, nonce: 7, sequence: 3}
	if pk != want {
		t.Fatalf("got %+v, want %+v", pk, want)
	}
	ack, err := openPacket(buildAck(222, 111, 7, 3))
	if err != nil {
		t.Fatal(err)
	}
	if ack.kind != pktAck || ack.sender != 222 || ack.recipient != 111 || ack.nonce != 7 || ack.sequence != 3 {
		t.Fatalf("ack = %+v", ack)
	}
}

func TestReliableRepeatsUntilAcknowledged(t *testing.T) {
	a, err := net.ListenPacket("udp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer a.Close()
	b, err := net.ListenPacket("udp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer b.Close()

	r := newReliability()
	r.send(a, b.LocalAddr(), 111, 222, "CONNECTRESPONSE 5 answer")
	buf := make([]byte, 2048)
	var pk discoveryPacket
	for i := 0; i < 2; i++ {
		_ = b.SetReadDeadline(time.Now().Add(2 * time.Second))
		n, _, err := b.ReadFrom(buf)
		if err != nil {
			t.Fatalf("copy %d: %v", i+1, err)
		}
		if pk, err = openPacket(buf[:n]); err != nil {
			t.Fatal(err)
		}
	}
	r.acknowledged(reliableKey{222, pk.nonce, pk.sequence})
	time.Sleep(50 * time.Millisecond)
	// Drain what was already on the way, then expect silence.
	for i := 0; ; i++ {
		_ = b.SetReadDeadline(time.Now().Add(700 * time.Millisecond))
		if _, _, err := b.ReadFrom(buf); err != nil {
			break
		}
		if i > 1 {
			t.Fatal("still repeating after the acknowledgement")
		}
	}
	k := reliableKey{222, 1, 1}
	if !r.first(k) || r.first(k) {
		t.Fatal("repeats are not recognised")
	}
}
