# Simplified M3/M4 deployment workflow

This change adds a bounded campaign path for the existing 17 M3/M4 rows (five CREATE rows and twelve bootstrap rows). The campaign lifetime is **900000 ms (15 minutes)**: it covers the full sequential execution, K2 waits and verification, with one hard expiry and no normal-path reauthorization. M2 remains on the existing Option B `prepare`/`execute` path and its journal, fences, installation and inventory are unchanged.

## Removed from the M3/M4 critical path

- seventeen issuer `activation-N.json` files;
- seventeen detached TV4 `APPROVE_ONCE` conversations;
- per-row human review and per-row clock-attestation ceremony;
- manual intermediate GitHub evidence handoffs.

## Retained

- exact frozen source, compiler/artifacts, account map and ordered profile rows;
- Sepolia chain/genesis/anchor and K=2 checks;
- exact sender, recipient, nonce, value, calldata, CREATE address and gas bounds;
- aggregate fee cap and ordered plan digest;
- one issuer-signed campaign authorization with expiry;
- local signer custody through fd3; private keys never enter the campaign file;
- durable append-only journal, crash recovery, duplicate prevention and no-resend on ambiguity;
- receipt, canonical block, nonce, balance, bytecode and role/state checks;
- final manifest/export and one consolidated independent review after M3/M4.

## Command

```bash
node --import tsx scripts/sc10_option_b_cli.mjs execute-m3m4 \
  --directory "$OPERATIONAL_CASE_DIR" \
  --source-root "$DEPLOYMENT_SOURCE_E17" \
  --inventory-sha256 "$OPERATIONAL_INVENTORY_SHA256" \
  --provider-file "$ALCHEMY_PROVIDER_FILE" \
  --signer-config "$SIGNER_CONFIG" \
  --campaign-authorization "$CAMPAIGN_AUTHORIZATION"
```

Generate the exact message after M2 reconciliation, then sign only that message locally:

```bash
created=$(date -u +%s%3N)
expires=$((created + 900000))
node --import tsx scripts/sc10_option_b_cli.mjs prepare-m3m4-campaign \
  --directory "$OPERATIONAL_CASE_DIR" \
  --source-root "$DEPLOYMENT_SOURCE_E17" \
  --inventory-sha256 "$OPERATIONAL_INVENTORY_SHA256" \
  --created-at "$created" --expires-at "$expires" \
  --message "$OPERATIONAL_CASE_DIR/campaign-m3-m4.message.bin"
openssl pkeyutl -sign -rawin \
  -inkey "$HOME/.dao-sc10-issuer/issuer-private.pem" \
  -in "$OPERATIONAL_CASE_DIR/campaign-m3-m4.message.bin" \
  -out "$OPERATIONAL_CASE_DIR/campaign-m3-m4.signature.bin"
python3 - "$OPERATIONAL_CASE_DIR" "$created" "$expires" <<'PY'
import json, pathlib, sys
root, created, expires = map(pathlib.Path, [sys.argv[1], sys.argv[2], sys.argv[3]])
signature = (root / "campaign-m3-m4.signature.bin").read_bytes().hex()
assert len(signature) == 128
(root / "campaign-m3-m4.authorization.json").write_text(json.dumps({
  "format": "sc10-option-b-campaign-v1", "scope": "M3_M4",
  "createdAt": int(created.name), "expiresAt": int(expires.name),
  "signature": signature
}, separators=(",", ":")) + "\n")
PY
```

The owner reviews the exact message hash, expiry, plan and signer scope once, then
runs `execute-m3m4`. No private key or passphrase is printed or written to the
campaign files.

The campaign authorization is public JSON:

```json
{"format":"sc10-option-b-campaign-v1","scope":"M3_M4","createdAt":0,"expiresAt":0,"signature":"<128 lowercase hex characters>"}
```

`signature` covers the exact ordered M3/M4 plan, binding digest, chain/application identities through the existing binding digest, fee cap and expiry. The command refuses a plan mutation, expired authorization, wrong prefix, signer mismatch, nonce drift, estimate overrun, balance/reserve shortfall, reorg, non-K2 receipt or ambiguous journal tail.

The command is not live authorization by itself. The owner must provide the exact campaign file and local signer consent. On genuine failure or ambiguity, it stops; it never retries, resigns or resends automatically.
