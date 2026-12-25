// General next steps only: no treatment advice, because this is not a medical product.
const SEE_A_SPECIALIST = "Ask an eye specialist for a proper examination: only they can confirm or rule out a condition";

export const nextSteps = {
  ARMD: [SEE_A_SPECIALIST, "ARMD affects the macula, the centre of the retina, and so central vision"],
  Cataract: [SEE_A_SPECIALIST, "A cataract is a clouding of the lens of the eye"],
  "Diabetic Retinopathy": [SEE_A_SPECIALIST, "Diabetic retinopathy is damage to the retina's blood vessels linked to diabetes"],
  Glaucoma: [SEE_A_SPECIALIST, "Glaucoma damages the optic nerve and often has no early symptoms"],
  Normal: [
    "A \"Normal\" result does not rule out an eye condition: the model can be wrong and knows only four",
    "Keep having regular eye examinations"
  ]
};

export const COLOR_MAP = {
  ARMD: "#FF6B6B",  // Bright red
  Cataract: "#C471F5",  // Purple
  "Diabetic Retinopathy": "#4ECDC4",  // Turquoise
  Glaucoma: "#8FD3F4",  // Light blue
  Normal: "#95D45A"  // Light green
};

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL;

export const requestPrediction = async (file: File): Promise<any> => {
  const formData = new FormData();
  formData.append('image', file);

  try {
    const response = await fetch(`${BACKEND_URL}/predict`, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      throw new Error('Failed to get prediction');
    }

    const result = await response.json();
    return result;
  } catch (error) {
    console.error('Error getting prediction:', error);
    throw error;
  }
};
