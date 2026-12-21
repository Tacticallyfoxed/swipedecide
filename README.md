# SwipeDecide (Real-Time Sync Edition)

A self-hosted decision-making web app with Tinder-style swiping, ranked option weighting, weighted spinner voting, and automatic real-time sync across devices via Server-Sent Events (SSE) with persistent JSON storage.

## Run with Docker Compose
```bash
docker compose up -d --build
```
Open `http://localhost:8085` (or `http://<server-ip>:8085`). Both phones automatically stay in sync while keeping each person's active swiper selection independent.

You can also create separate rooms by adding `?room=movie-night` to the URL.
