import { Card, CardContent } from "@/components/ui/card";
import { Github, Globe } from "lucide-react";

const links = [
  {
    icon: Globe,
    title: "Send a message",
    text: "Contact details are on my portfolio.",
    label: "Open the portfolio",
    href: "https://venkatneerajreddy.netlify.app",
  },
  {
    icon: Github,
    title: "Report a problem",
    text: "Questions and faults about this project are welcome on GitHub.",
    label: "Open an issue",
    href: "https://github.com/Neerajreddy-2005/Retinal-AI/issues",
  },
];

const Contact = () => (
  <div className="container mx-auto py-12 px-6">
    <div className="text-center mb-12">
      <h1 className="text-4xl font-bold mb-4">Contact</h1>
      <p className="text-gray-600 max-w-2xl mx-auto">
        RetinalAI is a student project by Venkat Neeraj Reddy, not a clinic. For a question about your eyes, 
        please see an eye specialist.
      </p>
    </div>

    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto">
      {links.map(({ icon: Icon, title, text, label, href }) => (
        <Card key={href}>
          <CardContent className="p-6">
            <Icon className="h-8 w-8 mb-4 text-primary" aria-hidden="true" />
            <h2 className="font-medium text-lg mb-2">{title}</h2>
            <p className="text-gray-600 mb-4">{text}</p>
            <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary font-medium underline">
              {label}
            </a>
          </CardContent>
        </Card>
      ))}
    </div>
  </div>
);

export default Contact;
