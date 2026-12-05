# webuntis-api

The README covers the library, its tests and its release. This is the one trap it doesn't mention.

## Logging Studienbuch's import out of WebUntis

The live tests log in with the account in `secrets/webuntis-live.env`. Studienbuch beta's import logs in with the
same school account on a schedule all day, and WebUntis ends a session when its account logs in elsewhere. The
agents' age key decrypts that file, so nothing stops `just test-live-sops` from logging in. Work with the unit and
contract tests. A live run needs Hauke's go first, and beta's import paused around it:

```sh
ssh srv-2 sudo -n fleet console studienbuch-beta import pause --by <you>   # returns once no import run reads
ssh srv-2 sudo -n fleet console studienbuch-beta import resume --by <you>
```
