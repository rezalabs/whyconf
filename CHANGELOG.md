# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.1] - 2026-12-30

### Fixed

- Report a tight verdict and a low-headroom warning when the all-connections estimate leaves less than 20% of RAM for the operating system, and align the verdict and exported comments with the thresholds on the Method page
- Keep the configured server in the Method URL and the Configure link after a reload

## [1.0.0] - 2026-12-29

### Added

- Generate a PostgreSQL starting configuration for versions 10 to 19 from the operating system, workload, memory, optional CPU and connection counts, storage type, and database size
- Show each setting beside its reason, with a link to the PostgreSQL documentation for the selected major version and the sources behind it
- Output a `postgresql.conf` fragment, `ALTER SYSTEM` statements, or a Docker Compose service, to copy or download
- Use LZ4 WAL compression and `io_uring` only after the build is confirmed to support them, so the default result starts on any build
- Show a map of the memory under normal load and with every connection busy, with a verdict
- Compare the result with the settings of a running server, leave out the ones it already has, and flag durability settings that are off
- Give steps to apply, check, and undo the configuration, for each format and operating system
- Warn about settings that can prevent startup, memory risks, and end-of-life releases
- Share a setup through a link that stores the form values in the URL
- Start from three example servers
- Explain the rules, the memory model, version support, and the sources on the Method page and in `docs/model.md`
- Switch between a light and a dark theme that follows the system preference, with a high-contrast variant
- Run entirely in the browser, with no backend, analytics, or account

[Unreleased]: https://github.com/rezalabs/whyconf/compare/v1.0.1...HEAD
[1.0.1]: https://github.com/rezalabs/whyconf/tree/v1.0.1
[1.0.0]: https://github.com/rezalabs/whyconf/tree/v1.0.0
