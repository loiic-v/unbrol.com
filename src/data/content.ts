export const tagline = "Your site, minus the brol.";
export const description =
  "We remove code that slows your site down, make your services easier to find and automate the chores that eat up your morning.";

export const services = [
  {
    name: "Unclutter",
    area: "Web development",
    question: "Why is our site so slow?",
    example: "Someone wants a quote. The chat bubble loads first. The form comes last.",
    response:
      "We find out what’s making people wait. We cut what nobody uses and make sure the form works while the rest of the page loads.",
    action: "Show us the slow page",
  },
  {
    name: "Unveil",
    area: "Search & AI",
    question: "Why can’t people find our services?",
    example: "Do you deliver to Ixelles? The answer is on page 8 of a PDF.",
    response:
      "We put that answer on the page where people place an order. We give search engines and AI tools the same information in a format they can read.",
    action: "Tell us what’s missing",
  },
  {
    name: "Unleash",
    area: "Automation",
    question: "Why are we entering everything twice?",
    example: "Every morning, someone copies yesterday’s enquiries into the customer database.",
    response:
      "We connect your form to the database. Each request lands in the right place with a draft reply for your team to check.",
    action: "Describe the task",
  },
];

export const organization = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "UNBROL",
  alternateName: "UNBRØL",
  url: "https://unbrol.com/",
  foundingDate: "2007",
  address: {
    "@type": "PostalAddress",
    addressLocality: "Brussels",
    addressCountry: "BE",
  },
  contactPoint: { "@type": "ContactPoint", url: "https://unbrol.com/#contact" },
  description,
  makesOffer: services.map(({ name, area, example, response }) => ({
    "@type": "Offer",
    itemOffered: {
      "@type": "Service",
      name,
      serviceType: area,
      description: `${example} ${response}`,
    },
  })),
};
