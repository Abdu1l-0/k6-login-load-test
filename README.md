# Login API Load Test (k6)

A k6 load test for a login endpoint (`POST /api/v1/auth/login`), run against a local Python mock server.

> **Scope:** these results come from the mock server, not a real banking API. They do not measure real API performance. The mock accepts any non-empty username and password, so password checking is not tested.

The exercise sheet specifies JMeter. This project covers the same steps with k6.

## Results (50 virtual users, 5 minutes)

| Metric | Result | Target | Status |
|---|---|---|---|
| Failed requests | 6.28% (893 of 14,215) | below 1% | ❌ Fail |
| Checks passed | 93.72% | above 99% | ❌ Fail |
| p95 response time | 4 ms | below 1,000 ms | ✅ Pass |

| Virtual users | Duration | Login attempts | Result |
|---|---|---|---|
| 1 | 30 s | 30 | No errors seen |
| 10 | 60 s | 600 | Thresholds missed |
| 50 | 5 min | 14,215 | Thresholds missed |

The files in `results/` are from the 50-user run.

**Likely cause (not yet confirmed by a retest):** the mock server uses Python's default queue of 5 waiting connections and closes each connection after one reply, so every login opens a new one.

See the [full report](docs/Login_load_test_report.pdf) for details.

## Project structure

```
.
├── login-load-test.js      # k6 test script
├── mock_login_server.py    # local mock login server
├── users.csv               # 100 dummy test accounts
├── results/
│   ├── login-load-report.html
│   └── login-load-summary.json
└── docs/
    └── Login_load_test_report.pdf
```

## Requirements

- [k6](https://grafana.com/docs/k6/latest/set-up/install-k6/)
- Python 3 (standard library only)

## How to run

1. Start the mock server:

   ```bash
   python mock_login_server.py
   ```

2. In a second terminal, from the project folder, run the 50-user test:

   ```bash
   k6 run -e BASE_URL=http://127.0.0.1:8080 login-load-test.js
   ```

For the smaller runs:

```bash
k6 run -e BASE_URL=http://127.0.0.1:8080 --vus 1 --duration 30s login-load-test.js
k6 run -e BASE_URL=http://127.0.0.1:8080 --vus 10 --duration 60s login-load-test.js
```

Each run writes `login-load-report.html` and `login-load-summary.json` to the current folder. Git ignores these, so the saved copies in `results/` stay unchanged.

## Configuration

| Variable | Used by | Default | Purpose |
|---|---|---|---|
| `BASE_URL` | test script | `http://localhost:8080` | Server under test |
| `DEBUG_FAILURES` | test script | off | Set to `true` to log each failed login |
| `MOCK_HOST` | mock server | `127.0.0.1` | Listen address |
| `MOCK_PORT` | mock server | `8080` | Listen port |
| `MOCK_DELAY_MS` | mock server | `0` | Artificial delay per request |

Pass script variables with `-e NAME=value`. Set server variables in the environment before starting the server.

## How the test works

- Ramps to 50 virtual users over 30 s, then holds for 270 s
- Reads credentials from `users.csv` and reuses them in rotation
- Extracts `data.accessToken` from each response
- Checks for status 200, `accessToken` in the body, and a successfully extracted token
- Pauses 1 s between logins

## Next steps

1. Raise the mock server's `request_queue_size` from 5 to 128.
2. Repeat the 50-user test against the same targets.
3. Run the test against the real banking API, with permission from its owner.

## Authors

Abdullah Almithn, Abdullatif Almeneea, Abdulmohsen Almudlij, Abdullah Albahlal, Abdulrahman Alfawaz
