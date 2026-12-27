const Contact = () => (
  <div className="page">
    <div className="max-w-[42rem] py-8">
      <h1 className="text-title font-semibold">Contact</h1>
      <p className="mt-2">
        RetinalAI is a student project by Venkat Neeraj Reddy, not a clinic. For a question about your eyes, see an eye
        specialist.
      </p>
      <h2 className="mt-8 text-lg font-semibold">Send a message</h2>
      <p className="mt-1">
        Contact details are on{" "}
        <a className="link" href="https://venkatneerajreddy.netlify.app" target="_blank" rel="noopener noreferrer">my portfolio</a>.
      </p>
      <h2 className="mt-6 text-lg font-semibold">Report a problem</h2>
      <p className="mt-1">
        Questions and faults are welcome as{" "}
        <a className="link" href="https://github.com/Neerajreddy-2005/Retinal-AI/issues" target="_blank" rel="noopener noreferrer">an issue on GitHub</a>.
        Please don't attach photos of patients.
      </p>
    </div>
  </div>
);

export default Contact;
