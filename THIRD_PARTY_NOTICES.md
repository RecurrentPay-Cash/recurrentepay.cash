# Third-Party Notices

RecurrentPay.Cash is released into the public domain under **The Unlicense**
(see `LICENSE`). It uses the following third-party dependencies under their own
licenses. This file records the ones whose licenses are **not** public-domain/MIT
and therefore need an explicit notice.

## LGPL-3.0-or-later

The WizardConnect libraries are licensed under the **GNU Lesser General Public
License, version 3.0 or later (LGPL-3.0-or-later)**. They are used **unmodified**
as npm dependencies (not vendored into this repository).

| Package | Version | License | Source |
|---|---|---|---|
| `@wizardconnect/core` | 0.2.11 | LGPL-3.0-or-later | https://gitlab.com/riftenlabs/lib/wizardconnect |
| `@wizardconnect/dapp` | 0.2.8 | LGPL-3.0-or-later | https://gitlab.com/riftenlabs/lib/wizardconnect |
| `@wizardconnect/react` | 0.2.7 | LGPL-3.0-or-later | https://gitlab.com/riftenlabs/lib/wizardconnect |

Copyright (C) 2026 Whiterun LLC and contributors.

### What this means for this project

LGPL is a **weak copyleft** license. It applies to the WizardConnect libraries
and to **modifications of those libraries** — not to the RecurrentPay.Cash
application that links against them. Accordingly:

- RecurrentPay.Cash remains under **The Unlicense**.
- The WizardConnect packages remain under **LGPL-3.0-or-later**; their copyright
  and license notices are retained in the dependency.
- Their source is available at the link above (unmodified upstream releases).
- If we ever patch or fork WizardConnect, those modifications must be published
  under LGPL-3.0-or-later (or GPLv3, which LGPLv3 permits), with source made
  available.

This is a licensing record, not legal advice. Confirm with counsel if the
distribution terms need review.

## Other dependencies

`nostr-tools` is **Unlicense**; `qrcode-generator` is **MIT**;
`@bch-wc2/interfaces`, `eventemitter3`, and the remaining tree are under their
respective (permissive) licenses as published on npm. Run
`pnpm licenses list` for the full inventory.