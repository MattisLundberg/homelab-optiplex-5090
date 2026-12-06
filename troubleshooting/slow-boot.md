# Slow boot

## Problem

Ubuntu took about 3 minutes to boot. `systemd-analyze blame` showed:

```text
2min 36ms systemd-networkd-wait-online.service
```

## Cause

The Ethernet interface was configured as required, but no cable was connected. The server was using Wi-Fi instead, so boot waited for a connection that never came.

## Solution

Mark the Ethernet interface as optional in the Netplan configuration:

```yaml
optional: true
```

## Verification

Reboot, then check that the delay is gone:

```bash
systemd-analyze blame
```
