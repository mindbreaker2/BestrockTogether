package main

// Reliable delivery of LAN signals, as Minecraft does it since 26.70: the receiver answers every
// pktReliable with a pktAck, and the sender repeats the packet until that arrives. Behaviour
// follows df-mc/go-nethernet (MIT).

import (
	"crypto/rand"
	"encoding/binary"
	"net"
	"sync"
	"time"
)

// resendDelays are the waits for an acknowledgement before each repeat.
var resendDelays = []time.Duration{100, 200, 400, 500, 500, 500, 500}

const (
	// seenLifetime is well above the sum of resendDelays.
	seenLifetime = 15 * time.Second
	maxSeen      = 1024
)

// reliableKey identifies one reliably sent packet exchanged with a client.
type reliableKey struct{ peer, nonce, sequence uint64 }

type reliability struct {
	mu       sync.Mutex
	nonce    uint64
	sequence uint64
	pending  map[reliableKey]bool      // sent by us, not acknowledged yet
	seen     map[reliableKey]time.Time // received, to drop repeats
}

func newReliability() *reliability {
	b := make([]byte, 8)
	_, _ = rand.Read(b)
	return &reliability{
		nonce:   binary.LittleEndian.Uint64(b),
		pending: map[reliableKey]bool{},
		seen:    map[reliableKey]time.Time{},
	}
}

// first records a received packet and reports whether it has not arrived before.
func (r *reliability) first(k reliableKey) bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	now := time.Now()
	for old, t := range r.seen {
		if now.Sub(t) > seenLifetime {
			delete(r.seen, old)
		}
	}
	if _, ok := r.seen[k]; ok {
		return false
	}
	if len(r.seen) < maxSeen {
		r.seen[k] = now
	}
	return true
}

func (r *reliability) acknowledged(k reliableKey) {
	r.mu.Lock()
	defer r.mu.Unlock()
	delete(r.pending, k)
}

func (r *reliability) waiting(k reliableKey) bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.pending[k]
}

// send delivers data to a client and repeats it in the background until it is acknowledged.
func (r *reliability) send(conn net.PacketConn, addr net.Addr, sender, peer uint64, data string) {
	r.mu.Lock()
	r.sequence++
	k := reliableKey{peer, r.nonce, r.sequence}
	r.pending[k] = true
	r.mu.Unlock()

	b := buildReliable(sender, peer, k.nonce, k.sequence, data)
	_, _ = conn.WriteTo(b, addr)
	go func() {
		defer r.acknowledged(k)
		for _, d := range resendDelays {
			time.Sleep(d * time.Millisecond)
			if !r.waiting(k) {
				return
			}
			if _, err := conn.WriteTo(b, addr); err != nil {
				return
			}
		}
	}()
}
