import { AwardsAdmin } from '@/components/admin/AwardsAdmin';

export default function AwardsPage() {
  return (
    <>
      <h1 className="adm-title">Awards</h1>
      <p className="adm-muted">Nourish Awards — stage images and MC notes. Images must be the LED shape (1520 × 640), PNG or JPEG, up to 4 MB. Replacing an image that is on screen updates the stage straight away.</p>
      <AwardsAdmin />
    </>
  );
}
