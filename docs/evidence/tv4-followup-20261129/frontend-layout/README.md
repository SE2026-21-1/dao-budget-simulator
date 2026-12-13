# Common frontend — long proposal fallback title

Actual CDC QA05 packet measured title-panel overflow555/816(winner),555/815(loser), not document-wide overflow. F43 DTO validation does not fix CSS. Candidate adds only min-width0 and overflow-wrapanywhere to existing detail h2; no truncation or handler changes.

After final CSS edit, actual Chrome157 on30/11: winner/loser at1366×900 and390×900, four PASS/exit0. [Browser/source CSS hash and full measurements](browser.json): panel scrollWidth=clientWidth, complete heading, badge inside/nonoverlapping, no viewport overflow/pageerrors/externalHTTP during recorded interval. Screenshots1366-winner/loser and390-winner/loser retained. Build/unit/CI verification is recorded separately in final-checks.txt at packet root.

Geometry-only **synthetic HTTP record replay**, not live API/freshness, wallet, another chain case or receiver proof. Original CDC summary/detail/transfers retained; constructed list and receipt-decoded VoteCast envelopes satisfy unchanged canonical consumer guards. No archived endpoint queries/DOM manipulation/appstate writes; RPC/wallet config blank. Harness/driver retained as text; owned Vite servers stopped and caches removed.

Initial setup failures: pagination.total vs totalCount, missing votes route, then empty-votes mismatch rejected by app (normal30s waits), and explorer decoder dependency resolution failure. Corrected replay—not product guards/timeouts/assertions. These notes are observations, not reconstructed raw logs. Actual APIUI proof remains separately sealed74payloads; no old campaign rerun or count aggregation.
