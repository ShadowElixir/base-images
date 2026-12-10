<h1 align="center">Unofficial BlueBuild Base Images: Live ISOs</h1>

<p align="center">
  <a href="https://github.com/ShadowElixir/base-images/actions/workflows/build-iso.yml"><img src="https://github.com/ShadowElixir/base-images/actions/workflows/build-iso.yml/badge.svg" alt="iso build badge" height="28"/></a>
</p>

<h1 align="center">Overview</h1>

- Live + installer ISOs for the [BlueBuild base images](https://github.com/blue-build/base-images), which don't ship ISOs of their own
- Images covered:

| Image / Desktop | Target image |
|-----------------|--------------|
| COSMIC | `fedora-cosmic` |
| GNOME | `fedora-silverblue` |
| KDE Plasma | `fedora-kinoite` |
| Fedora Base | `fedora-base` |

- Standard AMD/Intel, NVIDIA and NVIDIA Legacy variants for each one
- `latest` and `gts` releases, for x86-64 and arm64
- Fedora Base uses LXQt only in the live installer, the installed system has no desktop
- NVIDIA ISOs queue the BlueBuild signing key for Secure Boot, enroll it on first boot with the password `bluebuild`
- Rebuilt every day

<h1 align="center">Download</h1>

You can download the latest ISO file from:
- **[The website](https://shadowelixir.github.io/base-images/)**
- **[SourceForge](https://sourceforge.net/projects/base-images/files/)**
- The '[Actions](https://github.com/ShadowElixir/base-images/actions/workflows/build-iso.yml)' page

ISOs of 10 GB or more are split on SourceForge, download all the `.7z.###` parts and extract the `.001` file.

*credits to [nightly.link](https://github.com/oprypin/nightly.link) for allowing artifact downloads without needing an account*

<h1 align="center">Building</h1>

- `.github/workflows/build-iso.yml` pulls `ghcr.io/blue-build/base-images/<image>:<tag>`, adds the live/installer tools from `iso/` and packs it with [Titanoboa](https://github.com/ublue-os/titanoboa)
- Runs daily and on manual dispatch, use the `only` input to build a subset *(e.g. `kinoite-nvidia-open`)*
- Artifacts are kept for 4 days
- SourceForge uploads need the `SF_SSH_KEY` secret *(and `SF_API_KEY` to set the default download)*
- Made the same way as [ShadowOS](https://github.com/ShadowElixir/shadowos-linux)