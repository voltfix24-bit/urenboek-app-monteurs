# src/components/monteur

- `MonteurShell` sets `monteur-dark` on `<body>`; legacy components inside monteur screens are themed via that class's CSS variables. Why: portalled sheets and the safe area must be dark too.
- Missing monteur profile data is decided only by `src/lib/profielGegevens.ts`. Why: card, step sheet and rows must agree.
