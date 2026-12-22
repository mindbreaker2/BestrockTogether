package main

import "testing"

func TestInfoURL(t *testing.T) {
	w := WorldConfig{Host: "example.com", Port: 19132}
	if got := infoURL(w); got != "http://example.com:19132/v1/join" {
		t.Errorf("plain: %s", got)
	}
	w.HTTPS = true
	if got := infoURL(w); got != "https://example.com:19132/v1/join" {
		t.Errorf("TLS: %s", got)
	}
}
