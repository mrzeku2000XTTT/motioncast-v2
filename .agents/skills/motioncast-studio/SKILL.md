---
name: motioncast-studio
description: Plan, build, and verify MotionCast V2 scenes, character blocking, camera work, or small editor changes using the existing stack. Use the 20-repo field guide for targeted tool choices and drills rather than installing a studio stack.
---

# MotionCast Studio

Start from the working V2 checkout and the user's intended take. Read the repository README and load [the 20-repo field guide](references/studio-field-guide.md) only for tool selection, learning exercises, or the Gatsby workflow.

1. Name the scene, cast, camera intent, duration, expected output, and a visible pass/fail check. For motion, hold a full-body camera on a floor reference and verify contact, planted feet, weight transfer, settle, and eyeline before adding a Ghost Mode move or cut. Keep recorded identities and shot boundaries intact.
2. Prefer the native timeline, rig, camera and scene builder, plus the shipped Three.js renderer and existing physics. Use outside tools as focused experiments. Keep alternate engines outside the editor unless a specific migration was requested; don't auto-install plugins or grant new integrations based on a social post.
3. If delegating, assign independent, bounded lanes with a stop condition. The lead integrates results and separates upstream findings, proposed experiments and locally verified behavior.
4. For a code change, work on the designated branch, run `python3 assemble.py` and `node --test tests/v2*.cjs`, and reproduce the user action in the browser. For an animation, use the actual editor and verify the resulting take or export. Do not claim an MP4 unless it was produced and checked; preserve local-reference privacy.
5. Report what changed, proof, and one remaining limitation if relevant. Do not confuse a rendered scene export with a source-code update. Publishing is scoped to the branch or destination the user approved.
