# AI office

## Premium Agent Office: building the 3D models

The models are built from our licensed Synty pack and Mixamo clips. They go to `~/.agent-office/premium/models`, outside this repo. Never commit or upload them.

1. Blender 4.5 LTS (not 5.x) is unpacked in `~/.local/opt/`, with no system install. Start it with `~/.local/opt/blender-run.sh`. The download is from download.blender.org and was checked against its sha256. Two libraries (libSM, libICE) are in `~/.local/opt/blender-libs`.
2. From the repo root, run (about 5 minutes):

       node agent-office/premium/build.mjs assets/synty/source/SourceFiles \
         --mixamo assets/mixamo --blender $HOME/.local/opt/blender-run.sh

   The models replace the ones in `~/.agent-office/premium/models`. To try a build elsewhere first, set `AGENT_OFFICE_PREMIUM_DIR` to another folder. It must be an absolute path (a leading `~` is fine) outside this repo.
3. Open the office:

       node agent-office/office/ctl.mjs start --open

Our copy of the converter already includes two fixes: Walking and Running stay in place, and `Net_Alpha.png` has its pattern in the green channel, where the app reads it. Clips with an exact name are preferred, so numbered duplicates such as `Talking (1).fbx` are ignored.

You can also give the pack's zip in place of the unzipped folder. It is unzipped into a temporary folder that the build removes when it ends. To test the build rules without Blender:

       node --test agent-office/premium/build.test.mjs
