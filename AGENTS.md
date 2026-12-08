# Working on Line Reader

- Update both `README.md` and `README.ko.md` in the same change as any new or changed user-facing feature. Keep the instructions in sync with the UI and the implemented behavior.
- After verifying the completed changes, commit them and push them to `origin/main`.

## Extension versioning

- Use `MAJOR.MINOR.PATCH` in the `version` field in `manifest.json`. Include the bump in the same commit as the completed extension change.
- Increase `MAJOR` for changes that break compatibility with existing features or saved data. Reset `MINOR` and `PATCH` to zero.
- Increase `MINOR` for new features and backward-compatible feature improvements. Reset `PATCH` to zero.
- Increase `PATCH` for backward-compatible fixes and other changes to shipped extension code.
- When shipping changes together, apply the highest applicable bump once. Changes limited to documentation keep the current version.
