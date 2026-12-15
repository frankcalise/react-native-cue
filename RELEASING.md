# Releasing react-native-cue

## Describe a change

From the repository root with Node 24 and pnpm 10, run `pnpm changeset`. Choose
`react-native-cue` and write a short note about what changes for an app developer.
Commit the generated Markdown file in `.changeset/` alongside the code.

For a fix, you can also use the noninteractive command.

```sh
pnpm changeset --patch react-native-cue -m "Keep the spotlight aligned after scrolling."
pnpm changeset status
```

- Use **patch** for compatible fixes, **minor** for new features and **major** for breaking changes. Include migration instructions for breaking changes.
- Skip the changeset for example-only, documentation or tooling work that needs no release. The Expo app stays private and keeps its own version.
- Leave the version and changelog to Changesets. Several changesets can ship together in one release at the highest requested bump.

## Review and ship

1. Merge the change into `main`. [Release Cue](https://github.com/frankcalise/react-native-cue/actions/workflows/release.yml) runs the shared checks. Pending changesets open or update a draft **Release react-native-cue** PR through the [Changesets version action](https://github.com/changesets/action).
2. Review the version, changelog and consumed changesets. If more changes land, wait for the PR to update. Mark it ready and merge when you want to publish.
3. The merge must change the stable package version, remove a changeset and include a matching changelog heading. The workflow builds and packs Cue, tests that tarball on iOS, Android and web, and runs Playwright. A separate job publishes the tested artifact to npm with provenance. The final job tags the tested commit as `vX.Y.Z` and creates a GitHub release with just that version’s notes.

Merging the version PR is the release decision. Keep direct writes to `main` and changes to the release workflow restricted to trusted maintainers. The check runs on the merged commit even if GitHub skips CI on a bot-created PR.

## Repository setup

- In [Actions settings](https://github.com/frankcalise/react-native-cue/settings/actions), allow GitHub Actions to create and approve pull requests. Keep the default workflow token read-only. The version job creates PRs and leaves review and merging to maintainers.
- Configure [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/) for `react-native-cue`, GitHub repository `frankcalise/react-native-cue`, workflow filename `release.yml`, permission `publish`, and no environment. The publish job uses a GitHub-hosted runner and OIDC. No npm secret is needed.

To set up trust from a signed-in maintainer account with a recent npm CLI, run the following command once and confirm in the browser.

```sh
npm trust github react-native-cue --repo frankcalise/react-native-cue --file release.yml --allow-publish
```

## Rehearse locally

In a disposable copy with pending changesets, run these commands to preview the release.
`version-packages` consumes the notes and edits the checkout.

```sh
pnpm install --frozen-lockfile
pnpm version-packages
pnpm check
tarball=$(npm pack --ignore-scripts --silent)
pnpm test:package "./$tarball"
pnpm exec playwright install chromium
pnpm test:web
npm publish "./$tarball" --access public --dry-run
```

## Recover a failed release

Check the failed job and compare the registry integrity with the tested artifact before retrying.

```sh
version=$(node -p 'require("./package.json").version')
npm view "react-native-cue@$version" dist.integrity
printf 'sha512-'
openssl dgst -sha512 -binary "react-native-cue-$version.tgz" | openssl base64 -A
printf '\n'
```

- If npm has no such version, fix the failure and rerun the failed jobs on the same release commit.
- If npm succeeded and only the GitHub release failed, rerun **failed jobs** so only the tag and release job runs.
- If npm accepted the upload but the publish job lost its response, verify the hashes match before creating the missing GitHub release at the tested commit. If hashes differ, stop and investigate. Published versions cannot be reused.
