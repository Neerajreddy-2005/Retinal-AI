import Bar from "@/components/Bar";
import PageTop from "@/components/PageTop";
import TestResults from "@/components/TestResults";
import { CLASSES, CONFUSION, FOUND, KNOWN, MISSED_AT_NEW_HOSPITALS, MODEL_NAME, TRAINING_PHOTOS } from "@/utils/modelResults";

// From Kaggle. The complete list, with the others, is in the README.
const DATASETS = [
  { name: "RFMiD", url: "https://www.kaggle.com/datasets/andrewmvd/retinal-disease-classification" },
  { name: "APTOS 2019", url: "https://www.kaggle.com/datasets/mariaherrerot/aptos2019" },
  { name: "SMDG (glaucoma, 11 collections)", url: "https://www.kaggle.com/datasets/deathtrooper/multichannel-glaucoma-benchmark-dataset" },
  { name: "Eye Disease Image Dataset", url: "https://www.kaggle.com/datasets/linabennaa/original-eye-disease-image-dataset-mendeley" },
  { name: "Sylhet eye disease photos (cataract)", url: "https://www.kaggle.com/datasets/mahin661/eye-disease-classification-fundus-image-dataset" },
  { name: "FIVES", url: "https://www.kaggle.com/datasets/mohamedbounechada/fives-a-fundus-image" },
  { name: "JSIEC", url: "https://www.kaggle.com/datasets/linchundan/fundusimage1000" },
  { name: "Cataract dataset", url: "https://www.kaggle.com/datasets/jr2ngb/cataractdataset" },
  { name: "HYGD", url: "https://www.kaggle.com/datasets/nilesh2042/hillel-yaffe-glaucoma-dataset-hygd-images" },
  { name: "IDRiD (test only)", url: "https://www.kaggle.com/datasets/mariaherrerot/idrid-dataset" },
];

const share = ([found, total]: number[]) => (found / total) * 100;
const weakestFirst = [...FOUND].sort((a, b) => share(a.unseen) - share(b.unseen));

const Found = ({ found, colour }: { found: number[]; colour: string }) => (
  <td className="py-3 pr-4 align-top sm:pr-8">
    <Bar value={share(found)} className={colour} />
    <p className="mt-1 tabular-nums">
      {Math.round(share(found))}% <span className="block text-muted sm:inline">{found[0].toLocaleString("en")} of {found[1].toLocaleString("en")}</span>
    </p>
  </td>
);

const About = () => (
  <>
    <PageTop title="How often it is right">
      It does well on photos from hospitals it learned from, and much worse at hospitals it has never seen. A new clinic
      would see the weaker result, because its cameras and patients are different.
    </PageTop>
    <div className="page py-[clamp(3.5rem,8vw,7rem)]">

    <h2 className="sr-only">Three tests</h2>
    <TestResults />
    <p className="mt-10 max-w-[42rem]">
      <strong className="font-semibold">The figures for hospitals it trained on are probably too high.</strong> Some of those
      collections don't say which photos are of the same patient, so photos of one person can be in both training and
      testing. They also come from the cameras it learned from.
    </p>

    <section aria-labelledby="misses" className="mt-[clamp(5rem,10vw,9rem)]">
      <h2 id="misses" className="text-title font-light">What it misses</h2>
      <p className="mt-4 max-w-[42rem]">
        For each kind of photo, how many get their highest score for what they really show, weakest first. At new hospitals
        it finds a third of the cataracts, and about {MISSED_AT_NEW_HOSPITALS} photos that show a condition are answered "Normal".
      </p>
      <div className="mt-8">
        <table className="w-full table-fixed text-left text-[0.9375rem]">
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="w-[34%] py-3 pr-3 font-semibold">The photo shows</th>
              <th scope="col" className="py-3 pr-3 font-semibold">New hospitals</th>
              <th scope="col" className="py-3 font-semibold">Known hospitals</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {weakestFirst.map(({ name, known, unseen }) => (
              <tr key={name}>
                <th scope="row" className="py-3 pr-3 align-top font-normal">{name}</th>
                <Found found={unseen} colour="fill-correct" />
                <Found found={known} colour="fill-muted" />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>

    <section aria-labelledby="mix-ups" className="mt-[clamp(5rem,10vw,9rem)]">
      <h2 id="mix-ups" className="text-title font-light">What it mixes up</h2>
      <p className="mt-4 max-w-[42rem]">
        The largest mix-up is between glaucoma and normal. Each row is what the photo shows, each
        column the class with the highest score. {KNOWN.photos.toLocaleString("en")} photos from known hospitals.
      </p>
      <div className="mt-8 overflow-x-auto" tabIndex={0} role="region" aria-label="Mix-ups table">
        <table className="w-full text-right text-[0.9375rem] tabular-nums">
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="py-3 pr-5 text-left font-semibold">Photo shows</th>
              {CLASSES.map((label) => <th key={label} scope="col" className="px-4 py-3 font-semibold">{label}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {CONFUSION.map((row, i) => (
              <tr key={CLASSES[i]}>
                <th scope="row" className="py-3 pr-5 text-left font-normal">{CLASSES[i]}</th>
                {row.map((count, j) => (
                  <td key={CLASSES[j]} className={`px-4 py-3 ${i === j ? "bg-mint/60 font-semibold" : ""}`}>{count.toLocaleString("en")}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>

    <div className="mt-[clamp(5rem,10vw,9rem)] grid gap-16 md:grid-cols-2">
      <section aria-labelledby="limits">
        <h2 id="limits" className="text-title font-light">What it can't do</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>It has not been tested on patients or compared with doctors.</li>
          <li>It names four conditions only. Anything else is "another condition", or missed.</li>
          <li>A high score doesn't mean it is right.</li>
          <li>The heatmap comes from one of its two models, and can point at the edge of the photo rather than the disease.</li>
          <li>It refused 1,182 of 1,200 pictures that weren't eye photos, so a few get through.</li>
        </ul>
      </section>

      <section aria-labelledby="built">
        <h2 id="built" className="text-title font-light">How it was built</h2>
        <p className="mt-3">
          {MODEL_NAME} each score the photo, and their scores are averaged. Both started from weights learned on
          everyday photos, then learned from {TRAINING_PHOTOS} retinal ones.
        </p>
        <p className="mt-3">
          Copies, and photos known to be of one patient, are never in both training and testing. It was first built
          during an AI internship in 2025, and the model was rebuilt in 2026 with PyTorch. It runs on ONNX Runtime behind a small Flask API.
        </p>
      </section>
    </div>

    <section aria-labelledby="photos" className="mt-[clamp(5rem,10vw,9rem)]">
      <h2 id="photos" className="text-title font-light">Where the photos come from</h2>
      <p className="mt-4 max-w-[42rem]">
        These public Kaggle datasets, and a few others:{" "}
        <a className="link" href="https://github.com/Neerajreddy-2005/Retinal-AI#training-data" target="_blank" rel="noopener noreferrer">full list and credits</a>.
      </p>
      <ul className="mt-3 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
        {DATASETS.map(({ name, url }) => (
          <li key={name}>
            <a className="link inline-block py-2" href={url} target="_blank" rel="noopener noreferrer">{name}</a>
          </li>
        ))}
      </ul>
    </section>
    </div>
  </>
);

export default About;
