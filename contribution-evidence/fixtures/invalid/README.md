# Invalid fixtures

Each directory contains a deliberately invalid document or package. `reason.txt` states the expected rejection. For a single-document fixture, apply the included file over `examples/minimal/contribution/`; files not supplied by the fixture are inherited from that example. The `missing-document` case removes `limitations.json` from that base package. These are normative cases for the future PR2 validator; PR1 ships the data only.
