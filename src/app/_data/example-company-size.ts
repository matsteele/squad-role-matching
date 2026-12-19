// These numbers are INVENTED examples. They are not Squad's data and not the companies' real sizes.
// They exist only so the demo can show a sort by company size. They are never read by the model, settings,
// filters, weight factors, alerts or the eval. A real size field would replace this file.

/** Example head count by company id, one entry per company with an open role. */
export const EXAMPLE_COMPANY_SIZE: Record<string, number> = {
  "01599ab5-b7e9-4c66-acc3-e13d9430d126": 100,
  "06126b17-5d4e-400d-b033-30e96e61e973": 30,
  "0cf03d53-f100-4a2a-83df-5297af7d164e": 80,
  "0e26e070-7262-49ad-84c8-c367d838479e": 300,
  "14c066b5-b7bc-4016-be7a-25111641c02b": 100,
  "14d5296b-7bb3-46ea-9a15-174f3f2a9cfa": 100,
  "1f25e511-61c5-4731-9621-32a9b33530d6": 15,
  "26b05328-6fbc-4289-90c9-a87c16b20076": 250,
  "2d280411-a457-43b0-a27b-55da3d98ef2b": 120,
  "3509b20d-ff45-4c37-8639-245453e52085": 200,
  "39fb960d-b21c-45bd-aafe-0ba50e7db7c3": 120,
  "3b5a2cdd-994e-4ca2-af16-5aea211e9a11": 30,
  "41528117-c611-4666-af3c-dcac25fcfdbf": 150,
  "46fa5545-83b1-4d3a-b441-8e25ea62aa70": 20,
  "4f29a2cf-1be1-46e4-b840-6f364d58e856": 75,
  "502dfe1b-69fa-48ce-8b40-45a1fe0f1bd3": 20,
  "51455184-ffd2-4f3f-a196-067e3f6c469f": 20,
  "5b7209e0-21cc-415e-ac48-266bae38fc14": 150,
  "8c978755-4312-4273-a9a1-de9f7ea234f8": 200,
  "a218d3af-3330-438e-a70d-254494e287a4": 200,
  "a82cd5e4-6bea-4848-a47b-926385ddc104": 12,
  "c1aeb61e-3584-46d5-ad77-96e6f05de5ae": 50,
  "c81ecb24-b00d-4849-96af-d3eecfa54f8a": 120,
  "dc19e1de-3f37-4ef9-b895-8fd10a8e06f0": 40,
  "eafd7620-fa1d-4a78-93be-83888a2136f1": 25,
  "f0cdfdd2-f865-42e7-b70e-f9919561e2c1": 40,
  "fed70fc0-ec36-4c2f-b42b-69c14570d716": 250,
};

/** The example size for a company, or null when the id is missing or has none. */
export const exampleCompanySize = (companyId: string | null): number | null =>
  (companyId !== null && EXAMPLE_COMPANY_SIZE[companyId]) || null;
