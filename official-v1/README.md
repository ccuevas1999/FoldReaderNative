# FoldReader Official Version 1
Install the signed APK from the repository's **Releases** page once CI has published it. Install over an older FoldReader rather than uninstalling it to retain local settings, books, and reading progress.

The official source archive is stored in numbered binary parts because the signed installation file is distributed as a release asset, not committed into source control. Reassemble using:

```sh
cat official-v1/source.*.part > FoldReader_Official1_source.zip
unzip FoldReader_Official1_source.zip
```

The workflow checks the source hash, compiles the Android 17 production build, runs unit tests, validates package ID, version, 16 KB ZIP alignment and the permanent signing certificate, then publishes the APK and SHA-256 update metadata. Signing material is supplied only by the existing GitHub Actions secrets.

The in-app update checker polls the stable GitHub release on startup (at most every 12 hours); Settings can manually check at any time. New versions must use a higher Android version code, the same package name and permanent signing certificate. Android always prompts before installation.
