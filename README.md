# SwipeDecide

A lightweight, zero-backend decision-making web app with Tinder-style swiping, ranked option weighting, cross-device room sync codes, and a weighted spinner wheel with per-person approval voting.

## Features
- **Tinder-style swiping:** Drag cards or use keyboard arrows (`←` Nope, `↑` Super Like +1×, `→` Yes) with pass-and-play privacy handoff.
- **Add, remove & rank options:** Reorder priority (#1 gets +0.5×, #2 gets +0.25×) and set 1×–5× base weights with live probability percentages.
- **Shared room sync:** Add/rename participants and share a Room Sync Code or `#room=` link to merge votes across devices.
- **Weighted wheel & voting:** Spin mutual matches (or all options) and let everyone cast Approve or Veto votes before locking in the final choice.

## Push to GitHub / Deploy
This repo is already initialized with Git (`main` branch). To push it to a new remote repository:

```bash
cd swipedecide
git remote add origin <YOUR_REPO_URL>
git push -u origin main
```

To host it for free on **GitHub Pages**, go to your repository's **Settings → Pages**, set the source to the `main` branch (`/ (root)`), and save.
