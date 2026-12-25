# Retinal AI

**Retinal AI** is a screening prototype, not for clinical use, that suggests which of four retinal conditions a photo looks most like. The project features a React (Vite) frontend and a Flask backend with a TensorFlow Lite model. It reached 95.1% accuracy (450 of 473 test images, macro-F1 0.96) in 2025. The training code is not published yet, so that result can't be reproduced from this repository.
Visit the Website [Click Here](https://retinal-ai.netlify.app)

---

## 🗂️ Project Structure

```
Retinal-AI/
  ├── backend/
  │   ├── app.py                # Flask backend API
  │   ├── model.tflite          # TensorFlow Lite model
  │   ├── requirements.txt      # Backend dependencies
  │   └── venv/                 # (optional) Python virtual environment
  ├── frontend/
  │   ├── src/                  # React source code
  │   ├── public/               # Static assets
  │   ├── package.json          # Frontend dependencies
  │   ├── vite.config.ts        # Vite config
  │   └── ...                   # Other config and build files
  └── README.md                 # Project documentation
```

---

## 🛠️ How the Project Works

1. **User uploads a retinal image via the Screening page (frontend).**
2. **Frontend sends the image to the backend `/predict` endpoint.**
3. **Backend processes the image using a TensorFlow Lite model and returns a predicted condition.**
4. **Frontend displays the result and the score of every class.**

---

## 🖥️ Local Development & Setup

### 1. Clone the Repository
```bash
git clone https://github.com/Neerajreddy-2005/Retinal-AI.git
cd Retinal-AI
```

### 2. Backend Setup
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
npm install  # or bun install
```
- **Create a `.env` file in `frontend/` with:**
```
VITE_BACKEND_URL=http://localhost:5005
```
- **Run the frontend:**
```bash
npm run dev  # or bun run dev
```
- The frontend will start on `http://localhost:5173` by default.

---

## 📄 License
This project is licensed under the MIT License. 