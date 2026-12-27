import TestResults from "@/components/TestResults";
import { CLASSES, CONFUSION, FOUND, KNOWN, MISSED_AT_NEW_HOSPITALS, MODEL_NAME, TRAINING_PHOTOS } from "@/utils/modelResults";

// From Kaggle. The complete list, with the others, is in the README.
const DATASETS = [
  { name: "RFMiD", url: "https://www.kaggle.com/datasets/andrewmvd/retinal-disease-classification" },
  { name: "APTOS 2019", url: "https://www.kaggle.com/datasets/mariaherrerot/aptos2019" },
  { name: "SMDG (glaucoma, 11 collections)", url: "https://www.kaggle.com/datasets/deathtrooper/multichannel-glaucoma-benchmark-dataset" },
  { name: "Sylhet eye disease photos", url: "https://www.kaggle.com/datasets/mahin661/eye-disease-classification-fundus-image-dataset" },
  { name: "FIVES", url: "https://www.kaggle.com/datasets/mohamedbounechada/fives-a-fundus-image" },
  { name: "JSIEC", url: "https://www.kaggle.com/datasets/linchundan/fundusimage1000" },
  { name: "Cataract dataset", url: "https://www.kaggle.com/datasets/jr2ngb/cataractdataset" },
  { name: "HYGD", url: "https://www.kaggle.com/datasets/nilesh2042/hillel-yaffe-glaucoma-dataset-hygd-images" },
  { name: "IDRiD (test only)", url: "https://www.kaggle.com/datasets/mariaherrerot/idrid-dataset" },
];

const share = ([found, total]: number[]) => (found / total) * 100;
const weakestFirst = [...FOUND].sort((a, b) => share(a.unseen) - share(b.unseen));

const Bar = ({ found, colour }: { found: number[]; colour: string }) => (
  <td className="py-3 pr-4 align-top sm:pr-8">
    <div className="h-2 bg-raised" aria-hidden="true">
      <div className={`h-full ${colour}`} style={{ width: `${share(found)}%` }} />
    </div>
    <p className="mt-1 tabular-nums">
      {Math.round(share(found))}% <span className="block text-muted sm:inline">{found[0].toLocaleString("en")} of {found[1].toLocaleString("en")}</span>
    </p>
  </td>
);

const About = () => (
  <div className="page">
    <div className="max-w-[42rem] py-8">
      <h1 className="text-title font-semibold">How often it is right</h1>
      <p className="mt-2">
        It does well on photos from hospitals it learned from, and much worse at hospitals it has never seen. A new clinic
        would see the weaker result, because its cameras and patients are different.
      </p>
    </div>

    <h2 className="sr-only">Three tests</h2>
    <TestResults />

    <section aria-labelledby="misses" className="mt-14">
      <h2 id="misses" className="text-title font-semibold">What it misses</h2>
      <p className="mt-2 max-w-[42rem]">
        For each kind of photo, how many get their highest score for what they really show, weakest first. At new hospitals
        it finds a third of the cataracts, and about {MISSED_AT_NEW_HOSPITALS} photos that show a condition are answered "Normal".
      </p>
      <div className="panel mt-5 px-5 sm:px-6">
        <table className="w-full table-fixed text-left text-sm">
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="w-[34%] py-3 pr-3 font-medium">The photo shows</th>
              <th scope="col" className="py-3 pr-3 font-medium">New hospitals</th>
              <th scope="col" className="py-3 font-medium">Known hospitals</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {weakestFirst.map(({ name, known, unseen }) => (
              <tr key={name}>
                <th scope="row" className="py-3 pr-3 align-top font-normal">{name}</th>
                <Bar found={unseen} colour="bg-data" />
                <Bar found={known} colour="bg-control" />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>

    <section aria-labelledby="mix-ups" className="mt-14">
      <h2 id="mix-ups" className="text-title font-semibold">What it mixes up</h2>
      <p className="mt-2 max-w-[42rem]">
        Most mistakes are between glaucoma, diabetic retinopathy and normal. Each row is what the photo shows, each
        column the class with the highest score. {KNOWN.photos.toLocaleString("en")} photos from known hospitals.
      </p>
      <div className="panel mt-5 overflow-x-auto" tabIndex={0} role="region" aria-label="Mix-ups table">
        <table className="w-full text-right text-sm tabular-nums">
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="px-5 py-3 text-left font-medium">Photo shows</th>
              {CLASSES.map((label) => <th key={label} scope="col" className="px-4 py-3 font-medium">{label}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {CONFUSION.map((row, i) => (
              <tr key={CLASSES[i]}>
                <th scope="row" className="px-5 py-3 text-left font-normal">{CLASSES[i]}</th>
                {row.map((count, j) => (
                  <td key={CLASSES[j]} className={`px-4 py-3 ${i === j ? "bg-raised font-medium" : ""}`}>{count.toLocaleString("en")}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>

    <div className="mt-14 grid gap-12 md:grid-cols-2">
      <section aria-labelledby="limits">
        <h2 id="limits" className="text-title font-semibold">What it can't do</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>It has not been tested on patients or compared with doctors.</li>
          <li>It names four conditions only. Anything else is "another condition", or missed.</li>
          <li>A high score doesn't mean it is right.</li>
          <li>The heatmap comes from one of its two models, and can point at the edge of the photo rather than the disease.</li>
          <li>It refused 1,185 of 1,200 pictures that weren't eye photos, so a few get through.</li>
        </ul>
      </section>

      <section aria-labelledby="built">
        <h2 id="built" className="text-title font-semibold">How it was built</h2>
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

    <section aria-labelledby="photos" className="mt-14">
      <h2 id="photos" className="text-title font-semibold">Where the photos come from</h2>
      <p className="mt-2 max-w-[42rem]">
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
);

export default About;
