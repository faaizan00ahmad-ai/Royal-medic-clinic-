import Link from "next/link";
import { PHOTOS, pxImg } from "@/lib/photos";

/** 3D effect 4, door reveal: the clinic photo opens like two doors onto the booking message. */
export function DoorReveal() {
  return (
    <section className="s3-door" data-s3 aria-labelledby="door-t">
      <div className="s3-stage">
        <div className="s3-behind">
          <div>
            <p className="eyebrow">Welcome in</p>
            <h2 id="door-t">
              Your appointment, <em>without the wait.</em>
            </h2>
            <p>Pick a free time online in a few taps, or call us and we will find one for you.</p>
            <Link className="btn" href="/book">
              Book an appointment
            </Link>
          </div>
        </div>
        {/* eslint-disable @next/next/no-img-element -- stock placeholder until the clinic's photo shoot */}
        <div className="s3-leaf l" aria-hidden="true">
          <img {...pxImg(PHOTOS.receptionTeam, "50vw")} alt="" loading="lazy" />
          <span>Royal</span>
        </div>
        <div className="s3-leaf r" aria-hidden="true">
          <img {...pxImg(PHOTOS.receptionTeam, "50vw")} alt="" loading="lazy" />
          <span>Medics</span>
        </div>
        {/* eslint-enable @next/next/no-img-element */}
      </div>
    </section>
  );
}
