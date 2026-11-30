import PageHero from "@/components/PageHero";
import PhotoGrid from "@/components/PhotoGrid";
import Reveal from "@/components/Reveal";

export const metadata = { title: "Photos", description: "Sale days, cattle and the ranch at High Point Genetics." };

const SALE_DAY = ["sale-day-1", "sale-day-2", "sale-day-3", "sale-day-4", "sale-day-5", "pw012019-15", "pw012019-43", "pw012019-56", "pw012019-60", "pw012019-73", "pw012019-81", "img_8204", "img_8211"];
const RANCH = ["pw102317-7482", "pw102317-7557", "img_3190", "img_3500", "barn", "img_3621", "hpphoto", "touchdownforcover", "family-photo", "mom-and-dad", "indepaustralianvisitors", "bulldeliverdadkevinduckworth", "img-4732", "img_0691"];

export default function Photos() {
  return (
    <>
      <PageHero eyebrow="Photos" title={<>Life at <em className="text-wheat">High Point.</em></>} image="/img/site/pw012019-81.jpg" />
      <section className="container-x py-20">
        <Reveal><h2 className="font-display text-[36px] sm:text-[46px]">Sale day</h2></Reveal>
        <div className="mt-8"><PhotoGrid photos={SALE_DAY.map((f) => ({ src: `/img/site/${f}.jpg`, alt: "Sale day at High Point Genetics" }))} /></div>
        <Reveal><h2 className="mt-20 font-display text-[36px] sm:text-[46px]">The ranch, the cattle, the people</h2></Reveal>
        <div className="mt-8"><PhotoGrid photos={RANCH.map((f) => ({ src: `/img/site/${f}.jpg`, alt: "High Point Genetics ranch" }))} /></div>
      </section>
    </>
  );
}
