"""Sliding-window rate limits kept in memory."""

import threading
import time
from collections import defaultdict, deque


class RateLimiter:
    """Sliding-window limits kept in memory. Enough for one small instance."""

    def __init__(self, limits: list[tuple[int, float]]):
        self.limits = limits  # (max requests, window in seconds)
        self.hits: dict[str, deque[float]] = defaultdict(deque)
        self.lock = threading.Lock()

    def allow(self, key: str) -> bool:
        now = time.monotonic()
        longest = max(window for _, window in self.limits)
        with self.lock:
            hits = self.hits[key]
            while hits and now - hits[0] > longest:
                hits.popleft()
            for limit, window in self.limits:
                if sum(1 for t in hits if now - t <= window) >= limit:
                    return False
            hits.append(now)
            return True

    def reset(self) -> None:
        with self.lock:
            self.hits.clear()
