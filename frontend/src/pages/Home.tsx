import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Eye, Heart, Search, ChartArea, ArrowRight, CheckCircle } from "lucide-react";

const Home = () => {
  const features = [
    {
      title: "Image Analysis",
      description: "Upload a retinal photo and a ResNet50 model scores it in seconds",
      icon: <Search className="h-8 w-8 mb-4 text-accent-foreground group-hover:text-white" />
    },
    {
      title: "Five Classes",
      description: "Compares the photo with Cataract, AMD, DR, Glaucoma and Normal",
      icon: <Eye className="h-8 w-8 mb-4 text-accent-foreground group-hover:text-white" />
    },
    {
      title: "Every Score Shown",
      description: "Shows the score of every class in charts, not only the top answer",
      icon: <ChartArea className="h-8 w-8 mb-4 text-accent-foreground group-hover:text-white" />
    },
    {
      title: "Clear Limits",
      description: "A student screening prototype, not for clinical use: only a specialist can diagnose",
      icon: <Heart className="h-8 w-8 mb-4 text-accent-foreground group-hover:text-white" />
    }
  ];

  return (
    <div className="flex flex-col min-h-screen">
      {/* Hero Section */}
      <section className="hero-gradient py-20 px-6 rounded-b-3xl">
        <div className="container mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div>
              <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-white mb-6 leading-tight">
                Retinal Disease Screening
                <span className="text-primary-foreground"> Using Deep Learning</span>
              </h1>
              <p className="text-xl text-white font-medium mb-8 leading-relaxed">
                A screening prototype for five classes of retinal photo, with
                <span className="font-bold text-primary-foreground"> 95.1% accuracy</span> on 473 test
                images. Not for clinical use.
              </p>
            </div>
            <div className="flex justify-center lg:col-span-1">
              <img
                src="/hero-illustration.svg"
                alt="Retinal AI Analysis Illustration"
                className="rounded-2xl shadow-2xl max-w-full h-auto transform rotate-3 object-cover"
                style={{ maxHeight: "400px", width: "100%" }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-20 px-6 bg-gradient-to-br from-background via-accent to-background">
        <div className="container mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold mb-4 text-primary">What It Does</h2>
            <div className="h-1 w-20 bg-gradient-to-r from-primary to-secondary mx-auto mb-6"></div>
            <p className="text-lg text-foreground/80 max-w-2xl mx-auto font-medium">
              A deep-learning model that suggests which retinal condition a photo looks most like.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {features.map((feature, index) => (
              <Card key={index} className="border-none hover:shadow-xl transition-all duration-500 card-hover">
                <CardContent className="p-6 text-center">
                  <div className="flex justify-center">
                    <div className="text-accent-foreground">{feature.icon}</div>
                  </div>
                  <h3 className="font-bold text-lg mb-2">{feature.title}</h3>
                  <p className="text-gray-600">{feature.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works Section */}
      <section className="py-20 px-6 bg-white">
        <div className="container mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold mb-4 text-primary">How It Works</h2>
            <div className="h-1 w-20 bg-gradient-to-r from-primary to-secondary mx-auto mb-6"></div>
            <p className="text-gray-600 max-w-2xl mx-auto">
              From photo to result in three steps.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="bg-white border border-gray-200 p-8 rounded-xl text-center transform hover:scale-105 transition-all duration-300 shadow-lg">
              <div className="w-16 h-16 bg-primary rounded-full flex items-center justify-center mx-auto mb-6">
                <span className="text-white font-bold text-2xl">1</span>
              </div>
              <h3 className="font-bold text-xl mb-3 text-gray-900">Upload Your Scan</h3>
              <p className="text-gray-700">
                Choose a retinal (fundus) photo of up to 10 MB.
              </p>
            </div>
            
            <div className="bg-white border border-gray-200 p-8 rounded-xl text-center transform hover:scale-105 transition-all duration-300 shadow-lg">
              <div className="w-16 h-16 bg-primary rounded-full flex items-center justify-center mx-auto mb-6">
                <span className="text-white font-bold text-2xl">2</span>
              </div>
              <h3 className="font-bold text-xl mb-3 text-gray-900">AI Analysis</h3>
              <p className="text-gray-700">
                A ResNet50 model scores the photo for four conditions and Normal.
              </p>
            </div>
            
            <div className="bg-white border border-gray-200 p-8 rounded-xl text-center transform hover:scale-105 transition-all duration-300 shadow-lg">
              <div className="w-16 h-16 bg-primary rounded-full flex items-center justify-center mx-auto mb-6">
                <span className="text-white font-bold text-2xl">3</span>
              </div>
              <h3 className="font-bold text-xl mb-3 text-gray-900">See the Scores</h3>
              <p className="text-gray-700">
                See the predicted condition and the score of every class.
              </p>
            </div>
          </div>
          
          <div className="text-center mt-12">
            <Button 
              asChild 
              className="bg-white hover:bg-primary text-primary hover:text-white font-medium px-8 py-6 text-lg rounded-full"
            >
              <Link to="/diagnosis" className="flex items-center gap-2">
                Try It Now <ArrowRight className="h-5 w-5" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* CTA Section with white background */}
      <section className="py-20 px-6 bg-white">
        <div className="container mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div>
              <h2 className="text-3xl font-bold mb-4 text-primary">Try the Prototype</h2>
              <div className="h-1 w-20 bg-gradient-to-r from-primary to-secondary mb-6"></div>
              <p className="text-lg mb-8 text-gray-600">
                Upload a sample retinal photo and see how the model scores it. For a question about your own 
                eyes, see an eye specialist.
              </p>
              <Button 
                variant="secondary" 
                asChild
                className="bg-primary text-white hover:bg-primary/90 px-8 py-6 text-lg rounded-full"
              >
                <Link to="/diagnosis" className="flex items-center gap-2">
                  Open the Screening Page <ArrowRight className="h-5 w-5" />
                </Link>
              </Button>
            </div>
            <div className="max-w-md mx-auto lg:mx-0 lg:ml-auto">
              <div className="bg-gradient-to-br from-background via-accent to-background p-6 rounded-xl shadow-xl">
                <h3 className="font-bold text-xl mb-4">About the Model</h3>
                <ul className="space-y-3">
                  <li className="flex items-start">
                    <CheckCircle className="h-5 w-5 text-green-500 mr-2 mt-1 flex-shrink-0" />
                    <span>ResNet50 with transfer learning, trained in 2025.</span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="h-5 w-5 text-green-500 mr-2 mt-1 flex-shrink-0" />
                    <span>Trained on about 14,000 public retinal images.</span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="h-5 w-5 text-green-500 mr-2 mt-1 flex-shrink-0" />
                    <span>450 of 473 test images were classified correctly (95.1%).</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Home;

