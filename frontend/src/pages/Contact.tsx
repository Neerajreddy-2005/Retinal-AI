import PageTop from "@/components/PageTop";

const Contact = () => (
  <>
    <PageTop title="Contact">
      RetinalAI is a student project by Venkat Neeraj Reddy, not a clinic. For a question about your eyes, see an eye
      specialist.
    </PageTop>
    <div className="page grid gap-x-16 gap-y-14 py-[clamp(3.5rem,8vw,7rem)] md:grid-cols-2">
      <section>
        <h2 className="text-title font-light">Send a message</h2>
        <p className="mt-4 max-w-[30rem]">
          Contact details are on{" "}
          <a className="link font-semibold" href="https://venkatneerajreddy.netlify.app" target="_blank" rel="noopener noreferrer">my portfolio</a>.
        </p>
      </section>
      <section>
        <h2 className="text-title font-light">Report a problem</h2>
        <p className="mt-4 max-w-[30rem]">
          Questions and faults are welcome as{" "}
          <a className="link font-semibold" href="https://github.com/Neerajreddy-2005/Retinal-AI/issues" target="_blank" rel="noopener noreferrer">an issue on GitHub</a>.
          Please don't attach photos of patients.
        </p>
      </section>
    </div>
  </>
);

export default Contact;
