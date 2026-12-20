# Publishing checklist (maintainers)

The source is published at https://github.com/xiaoxiaoheng123/dsh-companion-kit. npm publishing still needs a maintainer's npm credentials.

1. Install Git (or use a machine with `git`/`gh`) and create a public repo, e.g. `dsh-companion-kit`. — done (v0.1.0 published on GitHub)
2. Set `repository`, `homepage`, `bugs` fields in `package.json` to the real URLs. — done
3. Run `npm test`, `npm run check`, then `npm pack --dry-run` and inspect the tarball file list.
4. Commit with conventional message: `feat: initial dsh-companion-kit MVP`.
5. Push to GitHub, add topics `dsh`, `dsh-plugin`, `deepseek-harness`, `tts`, `screen-companion`, `edge-tts`, `windows`. — done
6. When ready to publish the npm package: `npm whoami` (check 2FA/publish rights), then `npm publish --access public`.
7. Add install badges and the npm install path to README once live.
8. Respect third-party licenses: keep `LICENSE`, `vendor/LICENSE-dsh-voice-mode.txt`, `vendor/NOTICE.md`, and credit `dsh-see-now` (Apache-2.0) as a separate dependency.
