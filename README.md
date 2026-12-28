# Retinal AI

**Retinal AI** is a screening prototype, not for clinical use, that suggests which of four retinal conditions a photo looks most like. The project features a React (Vite) frontend and a Flask backend that averages an EfficientNet-B3 and a DINOv2 model with ONNX Runtime.

| Test | Photos | Right, all photos | Gives an answer | Right when it answers |
|---|---|---|---|---|
| New photos from hospitals it trained on | 3,338 | 79.4% (macro-F1 0.738) | 56% | 94% |
| Eight hospitals and collections it never trained on | 6,888 | **67.6%** (macro-F1 0.600) | 49% | 79% |
| IDRiD, kept for testing only (only diabetic retinopathy and normal) | 455 | 86.6% | 72% | 97% |

For the other photos it answers "Unsure". The figures for new hospitals come from models trained without them, two hospitals at a time; the website's model has trained on all eight. Everything is in [`training/report.json`](training/report.json).

**Known limits**
- The figures for hospitals it trained on are probably too high. RFMiD, APTOS 2019 and the Eye Disease Image Dataset don't say which photos are of the same patient, so photos of one person can be in both training and testing.
- The score needed to answer "Normal" was raised by hand from 0.64 to 0.72 after seeing the results, because more eyes with a condition were called normal than before. The shares of photos answered, and right when answered, are therefore slightly optimistic. IDRiD's results were seen by then too. The other figures don't depend on it.
- At new hospitals it finds 35% of the cataracts, 59% of the glaucoma and 51% of the other conditions.
- There, about 1 in 14 photos that show a condition still get the answer "Normal" (232 of 3,201). For glaucoma it is 165 of 1,049.
- A high score doesn't mean it is right. The heatmap shows what raised the score in one of the two models, which can be the edge of the photo rather than the disease. The black corners around the eye raise the score of every photo, so the heatmap leaves them out.
- 1,012 photos of G1020 were left out of the figures, because the model couldn't separate their glaucoma and normal labels (AUC 0.50). It is right on 35% of them.
- It refused 1,182 of 1,200 pictures that weren't eye photos.
- It has not been tested on patients or compared with doctors.

The version before it was right on 63.1% of the same 6,888 photos from new hospitals, and on 86.4% of IDRiD. It had learned from 224-pixel copies of the Eye Disease Image Dataset. This one learned from the full-size photos, with half of the photos in every step made less sharp, so that sharpness can't stand in for a disease. It names 77.7% of the photos from known hospitals right when they are shrunk to 224 pixels, against 79.4% as they are.

`training/train.py` trains and tests the models on two free Kaggle GPUs in about six hours. It needs a folder with the four collections below that aren't on Kaggle, which can't be shared here. `training/shrink_onnx.py` then halves the model file, because GitHub refuses files over 100 MB.

## Training data

Public eye-photo collections. Their photos are not in this repository, except for the website's six samples. The model never trained on those six. They were cropped and made smaller, and all are [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/):

- **ARMD and normal:** test photos of RFMiD, by Samiksha Pachade and others, 2021, [Data 6(2), 14](https://www.mdpi.com/2306-5729/6/2/14)
- **Cataract:** a mild one from [CSDI](https://huggingface.co/datasets/RainyNight/CSDI), by Zixun Xie and others, 2025. Only its stronger cataracts were used for training.
- **Diabetic retinopathy and both glaucoma photos:** `DR1263`, `Glaucoma388` and `Glaucoma76` of the [Eye Disease Image Dataset](https://doi.org/10.17632/s9bfhswzjb.1), by Mohammad Riadur Rashid and others, 2024. These three were in the part kept for testing.

The samples were picked because they are clear, so they don't show how often the model is right. The test results do.

The collections:

- **Trained on:** [ODIR-5K](https://huggingface.co/datasets/bumbledeep/odir), [RFMiD](https://www.kaggle.com/datasets/andrewmvd/retinal-disease-classification), [APTOS 2019](https://www.kaggle.com/datasets/mariaherrerot/aptos2019), [SMDG](https://www.kaggle.com/datasets/deathtrooper/multichannel-glaucoma-benchmark-dataset) (10 of its glaucoma collections), [Eye Disease Image Dataset](https://www.kaggle.com/datasets/linabennaa/original-eye-disease-image-dataset-mendeley), [Sylhet eye disease photos](https://www.kaggle.com/datasets/mahin661/eye-disease-classification-fundus-image-dataset) (only its cataracts: the others are small copies of the collection before it)
- **First used as new hospitals, then trained on:** [FIVES](https://www.kaggle.com/datasets/mohamedbounechada/fives-a-fundus-image), [JSIEC](https://www.kaggle.com/datasets/linchundan/fundusimage1000), [Cataract dataset](https://www.kaggle.com/datasets/jr2ngb/cataractdataset), [HYGD](https://www.kaggle.com/datasets/nilesh2042/hillel-yaffe-glaucoma-dataset-hygd-images), and four from outside Kaggle:
  - Chaksu: Harish Kumar J R, Chandra Sekhar Seelamantula and others, 2023, [figshare 20123135](https://doi.org/10.6084/m9.figshare.20123135), CC BY 4.0
  - CSDI: Zixun Xie and others, 2025, on Hugging Face, CC BY 4.0
  - PCO-nAMD: figshare 32873501, CC BY 4.0
  - FD3611: figshare 32086296, for academic and research use, no licence stated
- **Tested on only:** [IDRiD](https://www.kaggle.com/datasets/mariaherrerot/idrid-dataset)

Visit the Website [Click Here](https://retinal-ai.netlify.app)

---

## 🗂️ Project Structure

```
Retinal-AI/
  ├── backend/
  │   ├── app.py                # Flask backend API
  │   ├── model.onnx            # The trained model
  │   ├── model.json            # Its classes, picture size and "unsure" limits
  │   ├── save_samples.py       # Saves the answers for the website's sample photos
  │   ├── requirements.txt      # Backend dependencies
  │   └── venv/                 # (optional) Python virtual environment
  ├── frontend/
  │   ├── src/                  # React source code
  │   │   └── eye/              # The globe on the first page (WebGL, no library)
  │   ├── public/               # Sample photos and security headers
  │   ├── package.json          # Frontend dependencies
  │   ├── vite.config.ts        # Vite config
  │   ├── prerender.ts          # Writes each page's text into its HTML file after the build
  │   └── ...                   # Other config and build files
  ├── training/                 # Trains and tests the model (Kaggle GPU)
  └── README.md                 # Project documentation
```

---

## 🛠️ How the Project Works

1. **The visitor chooses or drops a retinal photo on the first page. The sample photos show saved answers of the same model, so they never wait for the server.**
2. **Frontend sends the image to the backend `/predict` endpoint.**
3. **Backend processes the image using the model and returns a predicted condition, "Unsure" or "Not an eye photo", with a heatmap.**
4. **Frontend displays the result and the score of every class.**

The pages can be read before the code has loaded. The globe is loaded after that; without WebGL, or when a visitor asks for less motion, the page shows plain photos instead.

---

## 🖥️ Local Development & Setup

### 1. Clone the Repository
```bash
git clone https://github.com/Neerajreddy-2005/Retinal-AI.git
cd Retinal-AI
```

### 2. Backend Setup (Python 3.12 or newer)
```bash
cd backend
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
pip install -r requirements.txt
```
- **Run the backend:**
```bash
python app.py
```
- The backend will start on `http://localhost:5005` by default.
- **Test it** (uses the real model): `python -m unittest test_app -v`

### 3. Frontend Setup
```bash
cd ../frontend
npm install
```
- **Create the settings file** (it holds `VITE_BACKEND_URL`, the backend's address): `cp .env.example .env`
- **Run the frontend:**
```bash
npm run dev
```
- The frontend will start on `http://localhost:5173` by default.
- **Check it:** `npm test`, `npm run lint` and `npm run build`
- A backend at another address also has to be allowed in `public/_headers` (`connect-src`).

### 4. After changing the model or a sample photo
Run `python save_samples.py` in `backend/`. A backend test fails when the saved answers no longer match the model.

---

## 📄 License
This project is licensed under the MIT License. 