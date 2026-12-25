
import { Link } from "react-router-dom";
import { Eye, Heart, Mail } from "lucide-react";

const Footer = () => {
  return (
    <footer className="bg-black text-white pt-12 pb-8 px-6">
      <div className="container mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="col-span-1">
            <Link to="/" className="flex items-center space-x-2">
              <Eye className="h-6 w-6 text-white" />
              <span className="text-xl font-bold text-white">
                Retinal<span className="text-accent">AI</span>
              </span>
            </Link>
            <p className="mt-4 text-white/90 text-sm leading-relaxed">
              A student screening prototype for retinal photos. Not for clinical use.
            </p>
          </div>
          <div className="col-span-1">
            <h3 className="font-medium text-lg mb-4">Quick Links</h3>
            <ul className="space-y-3">
              <li>
                <Link to="/" className="text-white/80 hover:text-white transition-colors text-sm flex items-center gap-2">
                  <Heart className="h-4 w-4" />
                  Home
                </Link>
              </li>
              <li>
                <Link to="/diagnosis" className="text-white/80 hover:text-white transition-colors text-sm flex items-center gap-2">
                  <Eye className="h-4 w-4" />
                  Screening
                </Link>
              </li>
              <li>
                <Link to="/about" className="text-white/80 hover:text-white transition-colors text-sm flex items-center gap-2">
                  <Heart className="h-4 w-4" />
                  About Us
                </Link>
              </li>
              <li>
                <Link to="/contact" className="text-white/80 hover:text-white transition-colors text-sm flex items-center gap-2">
                  <Mail className="h-4 w-4" />
                  Contact
                </Link>
              </li>
            </ul>
          </div>
          <div className="col-span-1">
            <h3 className="font-medium text-lg mb-4">About This Site</h3>
            <p className="text-white/80 text-sm leading-relaxed">
              Built by Venkat Neeraj Reddy. The code is on{" "}
              <a href="https://github.com/Neerajreddy-2005/Retinal-AI" target="_blank" rel="noopener noreferrer" className="underline hover:text-white">GitHub</a>.
            </p>
          </div>
        </div>
        <div className="border-t border-white/20 mt-10 pt-6">
          <p className="text-center text-white/80 text-sm">
            © {new Date().getFullYear()} RetinalAI
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;

