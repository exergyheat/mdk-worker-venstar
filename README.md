# mdk-worker-venstar

An [MDK](https://docs.mdk.tether.io/) **Worker Plugin** for Venstar thermostats (ColorTouch, local API v9). It is directory-loaded by `WorkerRuntimeV2`: an [`mdk-contract.json`](./mdk-contract.json) plus `src/` handlers, a device client and a mock device. It exports no module of its own.

Built to the [third-party Worker guide](https://docs.mdk.tether.io/guides/workers/build-a-worker/). Passes `mdk validate worker --path . --smoke`.

## Device setup

On the thermostat enable **Local API** (Wi-Fi settings). The API is unauthenticated HTTP on port 80, so keep it on a trusted network and never expose it publicly.

## Telemetry

All temperatures are normalised to °C regardless of the thermostat's display units.

| Channel | Type | Description |
|---|---|---|
| `temperature` | °C | Space temperature |
| `humidity` | % | Relative humidity |
| `heat_setpoint` / `cool_setpoint` | °C | Active setpoints |
| `mode` | string | `off`, `heat`, `cool`, `auto` |
| `state` | string | `idle`, `heating`, `cooling`, `lockout`, `error` |
| `fan` / `fan_running` | string / boolean | Fan setting / physically running |
| `away` | boolean | Away mode |
| `active_stage` | count | Active HVAC stages |
| `alerts` | object | Air Filter, UV Lamp, Service |
| `runtimes` | array | Daily equipment runtimes (minutes) |
| `snap` | object | All scalars plus alerts from one read |

## Commands

| Command | Params | Notes |
|---|---|---|
| `setMode` | `mode` (`off`/`heat`/`cool`/`auto`) | Keeps fan and setpoints |
| `setFan` | `fan` (`auto`/`on`) | |
| `setSetpoints` | `heat?`, `cool?` (°C, 4–37) | Checked against the device's own limits and, in auto mode, its minimum heat/cool gap |
| `setAway` | `away` (boolean) | |

Every write is audited as a JSON line, serialised per device, and never auto-retried.

## Use

```yaml
spec:
  workers:
    - name: venstar
      package: '@exergyheat/mdk-worker-venstar'
      config:
        devices:
          - id: venstar-1
            opts: { host: 192.168.1.50 }
```

`opts`: `host` (required), `port` (default 80), `timeoutMs` (default 5000). Set `config.mock: true` to run the bundled simulator instead of hardware.

## Develop

```bash
npm install
npm test                 # unit tests against the mock
npm run mock             # simulator on 127.0.0.1:18080
npx @tetherto/mdk-cli validate worker --path . --smoke
```

Requires Node >= 24 and npm 11 (< 12).

## License

Apache-2.0
