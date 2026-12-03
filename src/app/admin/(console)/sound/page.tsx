import { SoundBoard } from '@/components/admin/SoundBoard';

export default function SoundPage() {
  return (
    <>
      <h1 className="adm-title">Sound</h1>
      <p className="adm-muted">
        Tap a cue and the stage laptop plays it through the venue speakers. Use this on a phone or a laptop that does
        not feed the LED; never open the admin console on the stage laptop. The stage keeps its own copy of every
        sound, so cues start straight away.
      </p>
      <SoundBoard />
    </>
  );
}
