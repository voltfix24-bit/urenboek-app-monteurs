# src/components/monteur

- `MonteurShell` sets `monteur-dark` on `<body>`; legacy components inside monteur screens are themed via that class's CSS variables. Why: portalled sheets and the safe area must be dark too.
- Missing monteur profile data is decided only by `src/lib/profielGegevens.ts`. Why: card, step sheet and rows must agree.
- The own piece-rate setting has one query (`mijnStukwerkSleutel`, always the list of active opdrachtgever ids, no row limit); yes/no is derived with `select`, never cached as its own shape. Why: two shapes under one key crashed Profiel and hid the week button.
- Only a monteur with an own active piece-rate setting gets the Productie tab (`monteurTabs`); Uren stays reachable from Productie, and other menus are unchanged. Why: piece-rate workers report counts, not hours, but mixed work must remain bookable.
