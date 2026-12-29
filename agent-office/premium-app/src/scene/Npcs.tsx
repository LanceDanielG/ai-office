// The rest of the staff: people who work in the office but are not agents.
// They sit at their cubicles, chat in the kitchen and the lounge, and a few walk around.
import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SyntyAvatar } from './SyntyAvatar';
import type { Pose } from './Avatar';
import { STAFF, type Still, type Walker } from '../world/staff';
import { findPath, type P } from '../world/nav';
import { walkers } from '../world/runtime';

const angleLerp = (a: number, b: number, k: number) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
};

function StillNpc({ npc }: { npc: Still }) {
  const pose = useRef<Pose>({ mode: npc.mode, talking: !!npc.talking, gesture: npc.gesture ?? null });
  return (
    <group position={[npc.at.x, 0, npc.at.z]} rotation={[0, npc.at.rot, 0]}>
      <SyntyAvatar model={npc.model} palette={npc.palette} pose={pose} wear={npc.wear} />
    </group>
  );
}

function WalkingNpc({ npc }: { npc: Walker }) {
  const group = useRef<THREE.Group>(null!);
  const pose = useRef<Pose>({ mode: 'stand', talking: false, gesture: null });
  const st = useRef({ x: npc.stops[0].at.x, z: npc.stops[0].at.z, rot: npc.stops[0].at.rot, leg: 0, path: [] as P[], wait: npc.stops[0].wait });
  useEffect(() => {
    group.current.position.set(st.current.x, 0, st.current.z);
    const me = st.current;
    walkers.add(me);
    return () => { walkers.delete(me); };
  }, []);
  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const s = st.current;
    if (s.wait > 0) {
      s.wait -= dt;
      const stop = npc.stops[s.leg];
      s.rot = angleLerp(s.rot, stop.at.rot, 1 - Math.exp(-dt * 6));
      pose.current = { mode: 'stand', talking: !!stop.talking, gesture: stop.gesture ?? null };
      if (s.wait <= 0) {
        s.leg = (s.leg + 1) % npc.stops.length;
        s.path = findPath({ x: s.x, z: s.z }, npc.stops[s.leg].at);
      }
    } else if (s.path.length) {
      const next = s.path[0];
      const dx = next.x - s.x, dz = next.z - s.z, dist = Math.hypot(dx, dz), step = 1.25 * dt;
      if (dist <= step) {
        s.x = next.x; s.z = next.z;
        s.path.shift();
        if (!s.path.length) s.wait = npc.stops[s.leg].wait;
      } else {
        s.x += (dx / dist) * step;
        s.z += (dz / dist) * step;
        s.rot = angleLerp(s.rot, Math.atan2(dx, dz), 1 - Math.exp(-dt * 10));
      }
      pose.current = { mode: 'walk', talking: false, gesture: null };
    } else {
      s.wait = npc.stops[s.leg].wait;
    }
    group.current.position.set(s.x, 0, s.z);
    group.current.rotation.y = s.rot;
  });
  return (
    <group ref={group}>
      <SyntyAvatar model={npc.model} palette={npc.palette} pose={pose} wear={npc.wear} />
    </group>
  );
}

export function Npcs() {
  return (
    <>
      {STAFF.map((n, i) => (n.kind === 'still' ? <StillNpc key={i} npc={n} /> : <WalkingNpc key={i} npc={n} />))}
    </>
  );
}
