// Package wots implements the Go companion for gno.land/p/.../latent/wots
// (dual-hash SHA-256 + Keccak-256 Winternitz One-Time Signatures, w=16, n=32).
package wots

import (
	"crypto/sha256"
	"crypto/subtle"
	"fmt"

	"golang.org/x/crypto/sha3"
)

const (
	HashSize    = 32
	WinternitzW = 16
	MaxStep     = WinternitzW - 1
	Len1        = 64
	Len2        = 3
	Chains      = Len1 + Len2
	SigSize     = Chains * HashSize
)

var (
	domainMsg   = []byte("latent-wots-msg-v1|")
	domainSK    = []byte("latent-wots-sk-v1|")
	domainStepS = []byte("latent-wots-step-sha-v1|")
	domainStepK = []byte("latent-wots-step-kec-v1|")
	domainPKS   = []byte("latent-wots-pk-sha-v1|")
	domainPKK   = []byte("latent-wots-pk-kec-v1|")
	domainPKFin = []byte("latent-wots-pk-dual-v1|")
)

func keccak256Sum(data []byte) [32]byte {
	h := sha3.NewLegacyKeccak256()
	_, _ = h.Write(data)
	var out [32]byte
	h.Sum(out[:0])
	return out
}

func chainStep(pubSeed [32]byte, chainIdx byte, step byte, val [32]byte) [32]byte {
	var buf [24 + 32 + 2 + 32]byte
	if step&1 == 0 {
		copy(buf[0:24], domainStepS)
		copy(buf[24:56], pubSeed[:])
		buf[56] = chainIdx
		buf[57] = step
		copy(buf[58:90], val[:])
		return sha256.Sum256(buf[:])
	}
	copy(buf[0:24], domainStepK)
	copy(buf[24:56], pubSeed[:])
	buf[56] = chainIdx
	buf[57] = step
	copy(buf[58:90], val[:])
	return keccak256Sum(buf[:])
}

func chain(pubSeed [32]byte, chainIdx byte, startStep byte, steps byte, val [32]byte) [32]byte {
	cur := val
	for s := byte(0); s < steps; s++ {
		cur = chainStep(pubSeed, chainIdx, startStep+s, cur)
	}
	return cur
}

func messageDigits(msg []byte) [Chains]byte {
	buf := make([]byte, len(domainMsg)+len(msg))
	copy(buf, domainMsg)
	copy(buf[len(domainMsg):], msg)
	digest := sha256.Sum256(buf)

	var digits [Chains]byte
	csum := uint16(0)
	for i := 0; i < HashSize; i++ {
		hi := (digest[i] >> 4) & 0x0f
		lo := digest[i] & 0x0f
		digits[2*i] = hi
		digits[2*i+1] = lo
		csum += uint16(MaxStep-hi) + uint16(MaxStep-lo)
	}
	digits[64] = byte((csum >> 8) & 0x0f)
	digits[65] = byte((csum >> 4) & 0x0f)
	digits[66] = byte(csum & 0x0f)
	return digits
}

func commitPublicKeyEndpoints(pubSeed [32]byte, endpoints *[Chains][32]byte) [32]byte {
	const headerLen = 22
	raw := make([]byte, headerLen+HashSize+Chains*HashSize)

	copy(raw[0:headerLen], domainPKS)
	copy(raw[headerLen:headerLen+HashSize], pubSeed[:])
	off := headerLen + HashSize
	for i := 0; i < Chains; i++ {
		copy(raw[off:off+HashSize], endpoints[i][:])
		off += HashSize
	}
	shaRoot := sha256.Sum256(raw)

	copy(raw[0:headerLen], domainPKK)
	kecRoot := keccak256Sum(raw)

	var fin [23 + 32 + 32]byte
	copy(fin[0:23], domainPKFin)
	copy(fin[23:55], shaRoot[:])
	copy(fin[55:87], kecRoot[:])
	return sha256.Sum256(fin[:])
}

func deriveSecretChainElement(skSeed [32]byte, chainIdx byte) [32]byte {
	var buf [18 + 32 + 1]byte
	copy(buf[0:18], domainSK)
	copy(buf[18:50], skSeed[:])
	buf[50] = chainIdx
	return sha256.Sum256(buf[:])
}

// DerivePublicKeyHash derives the 32-byte dual-hash WOTS+ public key hash
// bit-for-bit identical to gno.land/p/.../latent/wots.DerivePublicKeyHash.
func DerivePublicKeyHash(skSeed, pubSeed [32]byte) [32]byte {
	var endpoints [Chains][32]byte
	for i := 0; i < Chains; i++ {
		sk := deriveSecretChainElement(skSeed, byte(i))
		endpoints[i] = chain(pubSeed, byte(i), 0, MaxStep, sk)
	}
	return commitPublicKeyEndpoints(pubSeed, &endpoints)
}

// Sign produces a 2,144-byte one-time dual-hash WOTS+ signature over msg.
func Sign(skSeed, pubSeed [32]byte, msg []byte) []byte {
	digits := messageDigits(msg)
	sig := make([]byte, SigSize)
	for i := 0; i < Chains; i++ {
		sk := deriveSecretChainElement(skSeed, byte(i))
		elem := chain(pubSeed, byte(i), 0, digits[i], sk)
		copy(sig[i*HashSize:(i+1)*HashSize], elem[:])
	}
	return sig
}

// Verify checks a 2,144-byte dual-hash WOTS+ signature against (pkHash, pubSeed, msg).
func Verify(pkHash, pubSeed [32]byte, msg, sig []byte) bool {
	if len(sig) != SigSize {
		return false
	}
	digits := messageDigits(msg)
	var endpoints [Chains][32]byte
	var elem [32]byte
	for i := 0; i < Chains; i++ {
		copy(elem[:], sig[i*HashSize:(i+1)*HashSize])
		remaining := MaxStep - digits[i]
		endpoints[i] = chain(pubSeed, byte(i), digits[i], remaining, elem)
	}
	got := commitPublicKeyEndpoints(pubSeed, &endpoints)
	return subtle.ConstantTimeCompare(got[:], pkHash[:]) == 1
}

// ExitMessagePQ matches pool/v2.ExitMessagePQ byte-for-byte.
func ExitMessagePQ(poolID uint64, nullifierHashHex, recipient, relayer string, fee int64) []byte {
	return []byte(fmt.Sprintf("latent-pq-exit-v1|%d|%s|%s|%s|%d", poolID, nullifierHashHex, recipient, relayer, fee))
}
