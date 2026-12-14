# Publishing react-native-cue

## Prepare a candidate

Use Node 24, pnpm 10 and a clean checkout of the release commit. Confirm the version in `package.json` matches its entry in `CHANGELOG.md`. For the first release, the version is `0.1.0`.

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm check
pnpm test:web
npm pack
pnpm test:package ./react-native-cue-0.1.0.tgz
npm publish ./react-native-cue-0.1.0.tgz --access public --dry-run
```

Review the package contents and integrity in the dry run. The tarball should contain only the manifest, license, README, changelog, source and compiled library. The package test installs that tarball and bundles both the core and animated examples on iOS, Android and web.

## Publish

Push the release commit to GitHub and check that [Check Cue](https://github.com/frankcalise/react-native-cue/actions/workflows/check.yml) passes. Sign in with the npm account that should own the package and enable two-factor authentication.

```sh
npm login --registry=https://registry.npmjs.org/
npm whoami --registry=https://registry.npmjs.org/
```

The next command makes the tested tarball public under the `latest` tag. A published name and version cannot be reused. Complete the npm authentication prompt.

```sh
npm publish ./react-native-cue-0.1.0.tgz --access public --registry=https://registry.npmjs.org/
```

## Verify and tag

Compare the registry integrity with the dry run before tagging the release commit.

```sh
npm view react-native-cue@0.1.0 version dist.integrity --registry=https://registry.npmjs.org/
git tag -a v0.1.0 -m "react-native-cue 0.1.0"
git push origin v0.1.0
```

Create a GitHub release from `v0.1.0` with the corresponding changelog entry. Check the install instructions and demo images on [npm](https://www.npmjs.com/package/react-native-cue).
