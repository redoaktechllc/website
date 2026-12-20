// Representative lesson content for the Learning Engine prototype: one lesson per published node.
// Each lesson explains, shows an example, asks the learner to produce something, then checks
// understanding. Checks explain why every choice is right or wrong; they never just mark it.
//
// TODO(copy): drafted by Claude (2026-12-20) as representative curriculum. Not approved copy; the
// approved Level 1 lesson bodies replace these (client-portal-and-growth.md §16 "Content").
import type { Lesson } from "./types";

export const lessons: Lesson[] = [
  {
    id: "how-llms-work",
    node: "how-llms-work",
    title: "How language models work",
    minutes: 12,
    blocks: [
      {
        kind: "text",
        heading: "A prediction machine",
        body: [
          "A language model is trained on a huge amount of text until it gets very good at one thing: given some words, predict the words that come next. When you ask it a question, it writes the answer one small piece at a time, each piece the most likely next step given everything before it.",
          "It does not look facts up in a database while it writes. It produces text that fits the patterns it learned. Most of the time the most likely answer is also the right one, which is why it is so useful. Sometimes it isn't, and the model can't tell the difference.",
        ],
      },
      {
        kind: "example",
        title: "Why it sounds so sure",
        body: [
          "Ask a model for a quote from a small local newspaper. It will happily produce one, with a headline and a date. The text fits the pattern of a real quote, so the model writes it with the same confidence as a true one.",
          "Fluency is a property of the writing. Accuracy is a property of the facts. The model is trained for the first; you are responsible for the second.",
        ],
      },
      {
        kind: "exercise",
        id: "llm-explain",
        prompt: "Explain to a friend, in two or three sentences, what a language model does when it answers a question. Use your own words.",
        placeholder: "It reads what I wrote and…",
        lookFor: ["Mentions predicting likely next words or text", "Says it doesn't look facts up as it writes", "Plain words a friend would follow"],
      },
    ],
    check: [
      {
        id: "q1",
        question: "A model gives you a detailed, confident answer. What does its confidence tell you?",
        choices: [
          { text: "That the answer is very likely correct", why: "Confidence comes from how fluent the text is, not from checking facts. A made-up answer reads just as confidently." },
          { text: "Very little about whether it's correct", correct: true, why: "Right. The model writes in the same confident style whether or not the facts are true." },
          { text: "That it found the answer in a trusted source", why: "Unless the tool shows you a source it actually searched, the model wrote from patterns, not from a lookup." },
        ],
      },
      {
        id: "q2",
        question: "Which task plays to a language model's strengths?",
        choices: [
          { text: "Turning your rough notes into a clear email", correct: true, why: "Yes. Rewriting and organizing text you supply is exactly what pattern prediction does well, and you can check the result against your notes." },
          { text: "Telling you today's exact stock price", why: "That is a live fact it can't know from training. Unless the tool searches the web, it will guess." },
          { text: "Confirming a legal deadline for your case", why: "High stakes and specific facts: the model may be wrong and sound sure. Check with the source or a professional." },
        ],
      },
    ],
    tutor: {
      prompts: [
        "When you type the start of a text message, what does your phone's keyboard suggest? How might that relate?",
        "If the model writes one piece at a time, where would a wrong fact come from?",
      ],
      hints: [
        "Think about the difference between sounding right and being right.",
        "The model learned patterns from text. A pattern can be followed even when no real fact sits behind it.",
      ],
      explain:
        "A model continues text in the most likely way. Because good writing and true facts usually go together, it's usually right. When they don't, it still writes fluently. That's why you check facts that matter.",
    },
  },
  {
    id: "hallucinations",
    node: "hallucinations",
    title: "Hallucinations and checking answers",
    minutes: 10,
    blocks: [
      {
        kind: "text",
        heading: "When the pattern has no fact behind it",
        body: [
          "A hallucination is an answer that sounds right but isn't: an invented statistic, a book that doesn't exist, a policy your business never had. It happens most when you ask for specifics the model doesn't have, such as names, numbers, dates, quotes and sources.",
          "You can't switch hallucinations off, but you can make them rare and catch the rest. Give the model the facts yourself, ask it to say when it isn't sure, and check anything specific before you rely on it.",
        ],
      },
      {
        kind: "example",
        title: "Three habits that catch most mistakes",
        body: [
          "Ask for sources, then open them. An invented source falls apart the moment you click it.",
          "Ask the model to mark what it is unsure of. 'If you're not certain, say so' changes the answer more than you'd expect.",
          "Check the specifics: every number, name, date and quote in anything you send to someone else.",
        ],
      },
      {
        kind: "exercise",
        id: "hallu-spot",
        prompt: "Think of something you'd ask AI for at work or home this week. Which parts of the answer would you need to check, and how would you check them?",
        lookFor: ["Names the specific facts that need checking", "Describes a real way to check each one"],
      },
    ],
    check: [
      {
        id: "q1",
        question: "Where are hallucinations most likely?",
        choices: [
          { text: "Rewriting a paragraph you pasted in", why: "When you supply the text, the model has the facts in front of it. Errors here are rarer and easy to spot." },
          { text: "Specific names, numbers, dates and sources it wasn't given", correct: true, why: "Yes. Specifics the model doesn't have are where it fills the gap with something plausible." },
          { text: "Brainstorming ideas for a birthday party", why: "Ideas can't really be false. Hallucination matters when you need facts." },
        ],
      },
      {
        id: "q2",
        question: "The model cites an article to support its answer. What do you do?",
        choices: [
          { text: "Trust it, since it gave a source", why: "Models can invent sources that look completely real. A citation is a claim to check, not proof." },
          { text: "Open the source and confirm it says what the model claims", correct: true, why: "Right. Real sources hold up when you click them; invented ones don't." },
          { text: "Ask the model whether the source is real", why: "The model may confidently confirm its own invention. Check outside the chat." },
        ],
      },
    ],
    tutor: {
      prompts: ["What kinds of details in an answer would be embarrassing if they were wrong?", "How could you check a source without asking the AI?"],
      hints: ["Look for the specifics: names, numbers, dates, quotes.", "A source is only useful if you open it."],
      explain:
        "Hallucinations cluster around specifics the model wasn't given. Supplying facts, asking for uncertainty and checking specifics outside the chat catch most of them.",
    },
  },
  {
    id: "ai-safety-basics",
    node: "ai-safety-basics",
    title: "Safe and private AI use",
    minutes: 10,
    blocks: [
      {
        kind: "text",
        heading: "What never goes in",
        body: [
          "Treat a chatbot like a helpful stranger: useful, but not someone you hand your keys to. Passwords, account and card numbers, Social Security numbers, medical details and other people's private records never go into a chat.",
          "Most AI apps let you choose whether your conversations are used to train future models. Find that setting in the app you use and set it deliberately. Business and team plans usually keep your data out of training by default.",
        ],
      },
      {
        kind: "example",
        title: "Rewrite before you paste",
        body: [
          "Instead of pasting a client's email with their name, address and account number, replace them: 'Client A', '[address]', '[account]'. The model can still help you write the reply, and nothing private leaves your hands.",
        ],
      },
      {
        kind: "exercise",
        id: "safety-settings",
        prompt: "Open the AI app you use most. Where is its data or training setting, and what did you set it to? If you don't use one yet, write the three things you'd never paste into a chat.",
        lookFor: ["Names the actual setting and choice", "Or lists three concrete things that stay out"],
      },
    ],
    check: [
      {
        id: "q1",
        question: "You need help replying to a customer's complaint that includes their order number and home address. What's the safe approach?",
        choices: [
          { text: "Paste it all in; the AI company won't look", why: "You can't control where pasted data goes or how long it's kept. Remove what isn't needed." },
          { text: "Replace the personal details with placeholders, then ask for help", correct: true, why: "Yes. The model doesn't need the real address to help with tone and wording." },
          { text: "Don't use AI for customer emails at all", why: "That works, but it gives up real help. Placeholders keep you safe and still let AI do the work." },
        ],
      },
      {
        id: "q2",
        question: "What does a training or data setting in an AI app control?",
        choices: [
          { text: "Whether your conversations can be used to improve future models", correct: true, why: "Right. It decides whether your chats may become training data." },
          { text: "How smart the model is", why: "The setting doesn't change the model you're using; it changes what happens to your data." },
          { text: "Whether the AI can see your other apps", why: "That's about connected apps or permissions, a different setting." },
        ],
      },
    ],
    tutor: {
      prompts: ["If a stranger read this chat later, what would you not want them to see?"],
      hints: ["Placeholders like 'Client A' keep the help and drop the risk.", "Look under Settings → Data controls or Privacy in most apps."],
      explain:
        "Keep secrets and other people's private details out of chats, use placeholders when you need help with sensitive text, and set the app's data setting on purpose.",
    },
  },
  {
    id: "prompt-structure",
    node: "prompt-structure",
    title: "Prompt structure",
    minutes: 14,
    blocks: [
      {
        kind: "text",
        heading: "Four parts",
        body: [
          "Most disappointing answers come from prompts that leave the model guessing. A strong prompt answers the questions a smart new colleague would ask: Who is this for and why? What exactly do you want? What does good look like? What shape should the result take?",
          "That gives you four parts: context, task, examples and format. You don't need all four every time, but when an answer misses, one of them is usually what's missing.",
        ],
      },
      {
        kind: "example",
        title: "Before and after",
        body: [
          "Before: 'Write a post about our new hours.'",
          "After: 'I run a small bakery in Akron (context). Write a short Facebook post announcing we now open at 6am on weekdays (task). Friendly, not salesy, like this past post: \"Fresh rye is back on Saturdays!\" (example). Under 50 words, one emoji at most, end with our address (format).'",
        ],
      },
      {
        kind: "code",
        language: "text",
        caption: "A reusable prompt skeleton",
        code: "Context: I am [who] working on [what], for [audience].\nTask: [one clear request].\nExample: Here is something close to what I want: [sample].\nFormat: [length, structure, tone, what to leave out].",
      },
      {
        kind: "exercise",
        id: "prompt-rewrite-one",
        prompt: "Take a short request you might give AI, like 'help me with my resume', and rewrite it with all four parts.",
        lookFor: ["Context says who and why", "One clear task", "An example or reference", "A specific format"],
      },
    ],
    check: [
      {
        id: "q1",
        question: "An answer comes back far too long and formal. Which part of the prompt most likely needs work?",
        choices: [
          { text: "Context", why: "Context helps the model understand the situation, but length and tone are usually set by the format." },
          { text: "Format", correct: true, why: "Yes. Length, tone and structure are format. Say what you want: 'under 100 words, casual'." },
          { text: "Task", why: "The task was understood; it's the shape of the answer that's off." },
        ],
      },
      {
        id: "q2",
        question: "Why does an example help so much?",
        choices: [
          { text: "It shows the model what good looks like better than a description can", correct: true, why: "Right. Models are very good at matching a pattern they can see." },
          { text: "The model copies it word for word", why: "It uses the example as a pattern for style and shape, not as text to repeat. You can say 'match the tone, not the content'." },
          { text: "It makes the prompt longer, and longer is better", why: "Length alone doesn't help. Clear context and a good example do." },
        ],
      },
    ],
    tutor: {
      prompts: ["If you handed this request to a new colleague, what would they ask you first?", "Which of the four parts is your prompt missing?"],
      hints: ["Start with who it's for and why it matters.", "Tell the model the length and tone you want; it can't guess."],
      explain:
        "Context, task, examples and format remove the guesswork. When an answer misses, find the missing part instead of rewording the whole prompt.",
    },
  },
  {
    id: "iterating-prompts",
    node: "iterating-prompts",
    title: "Steering and iterating",
    minutes: 10,
    blocks: [
      {
        kind: "text",
        heading: "Edit the answer, not your hopes",
        body: [
          "The first answer is a draft. Instead of starting over, tell the model what to keep and what to change: 'Keep the opening, cut the second paragraph, make the ending a question.' Specific feedback gets a specific fix.",
          "Start a fresh chat when the conversation has drifted far from what you want, or when earlier mistakes keep coming back. A new chat with a better first prompt is often faster than ten corrections.",
        ],
      },
      {
        kind: "example",
        title: "Vague versus specific feedback",
        body: ["Vague: 'Make it better.' Specific: 'Shorter sentences, drop the jargon, and add one line on price.' The second tells the model exactly what better means to you."],
      },
      {
        kind: "exercise",
        id: "steer-feedback",
        prompt: "Write three pieces of specific feedback you could give on an AI draft that is 'too generic'.",
        lookFor: ["Each one names a concrete change", "At least one says what to keep"],
      },
    ],
    check: [
      {
        id: "q1",
        question: "An answer is mostly right but the tone is off. What's the most efficient next step?",
        choices: [
          { text: "Start a new chat with the same prompt", why: "You'd likely get a similar answer and lose what was right." },
          { text: "Tell it what to keep and how to change the tone", correct: true, why: "Yes. Keep what works, name the change." },
          { text: "Write 'try again'", why: "That gives the model nothing to go on, so the result is a coin toss." },
        ],
      },
    ],
    tutor: {
      prompts: ["What exactly would 'better' look like here?"],
      hints: ["Name one thing to keep and one thing to change.", "If the chat keeps repeating a mistake, a fresh start may be faster."],
      explain: "Treat answers as drafts and give feedback the way you would to a person: specific, with what to keep and what to change.",
    },
  },
  {
    id: "system-prompts",
    node: "system-prompts",
    title: "System prompts and instructions",
    minutes: 15,
    blocks: [
      {
        kind: "text",
        heading: "Instructions that stand",
        body: [
          "A system prompt is the set of instructions a model receives before any user message. It sets the role, the rules, the tone and, most importantly, what to do when it doesn't know. Custom GPTs, Claude projects and every AI assistant on a website are mostly a system prompt plus some documents.",
          "Good system prompts are specific about boundaries. 'Be helpful' is not a rule. 'Only answer from the facts below; if the answer isn't there, say you don't know and offer our phone number' is.",
        ],
      },
      {
        kind: "code",
        language: "text",
        caption: "A system prompt for a small business assistant",
        code: "You answer questions for Oak Street Bakery's website visitors.\n\nRules:\n- Answer only from the FACTS section. Do not guess.\n- If the answer is not in FACTS, say: \"I'm not sure. Please call us at [phone].\"\n- Keep answers under 60 words, friendly and plain.\n- Never take orders or payments in chat.\n\nFACTS:\n[hours, menu, address, policies]",
      },
      {
        kind: "exercise",
        id: "system-draft",
        prompt: "Draft a system prompt for an assistant in your own project. Include a role, at least three rules and what to do when it doesn't know.",
        lookFor: ["A clear role", "Three or more specific rules", "An explicit 'when unsure' fallback"],
      },
    ],
    check: [
      {
        id: "q1",
        question: "Which rule does the most to stop a customer assistant from inventing answers?",
        choices: [
          { text: "'Always be friendly and helpful'", why: "Tone matters, but 'helpful' can push the model to make something up rather than admit a gap." },
          { text: "'Answer only from the facts provided; otherwise say you don't know'", correct: true, why: "Yes. A clear boundary plus a fallback gives the model a safe thing to do when it lacks the answer." },
          { text: "'You are an expert in everything about our business'", why: "Telling it that it's an expert makes it more likely to answer confidently, not more likely to be right." },
        ],
      },
      {
        id: "q2",
        question: "How should you test a new system prompt?",
        choices: [
          { text: "Ask it the easy questions it should answer well", why: "Those matter, but they won't reveal where it breaks." },
          { text: "Also ask questions outside its facts, and try to get it to break its rules", correct: true, why: "Right. The edges are where system prompts fail." },
          { text: "Trust it if the wording is clear", why: "Models don't always follow instructions the way you expect. Only testing tells you." },
        ],
      },
    ],
    tutor: {
      prompts: ["What should your assistant do when someone asks something it can't answer?", "Which rule would you test first?"],
      hints: ["Boundaries beat adjectives: say what it must not do.", "Write the exact words it should use when unsure."],
      explain: "A system prompt defines role, rules and a fallback. The fallback for 'I don't know' is what keeps an assistant trustworthy.",
    },
  },
  {
    id: "context-windows",
    node: "context-windows",
    title: "Context windows and grounding",
    minutes: 12,
    blocks: [
      {
        kind: "text",
        heading: "What the model can see",
        body: [
          "Models read and write in tokens, small chunks of text, roughly three-quarters of a word each. The context window is how many tokens the model can consider at once: your instructions, the conversation so far and any documents you include.",
          "Anything inside the window, the model can use. Anything outside it, the model doesn't know about in that conversation. Grounding means putting the facts the model needs inside the window, so it answers from them instead of from memory.",
        ],
      },
      {
        kind: "example",
        title: "Grounded versus ungrounded",
        body: [
          "Ungrounded: 'What's our refund policy?' The model guesses something typical.",
          "Grounded: 'Here is our refund policy: [policy]. A customer asks whether they can return a cake after two days. Answer from the policy only.' Now the answer can be checked against the text you gave it.",
        ],
      },
      {
        kind: "exercise",
        id: "ground-it",
        prompt: "For your project, list the documents or facts you'd put in the context so the model answers accurately.",
        lookFor: ["Specific documents or facts", "Notes anything private that should stay out"],
      },
    ],
    check: [
      {
        id: "q1",
        question: "Why does grounding reduce hallucinations?",
        choices: [
          { text: "It makes the model smarter", why: "The model is the same. What changes is that the facts it needs are in front of it." },
          { text: "The model can answer from facts in its context instead of guessing", correct: true, why: "Yes. Given the facts, the most likely continuation is the correct one." },
          { text: "It turns off the model's imagination", why: "Nothing is switched off. Grounding changes what the model has to work with." },
        ],
      },
    ],
    tutor: {
      prompts: ["If the model has never seen your refund policy, what will it base its answer on?"],
      hints: ["Facts inside the window are usable; facts outside it don't exist for the model."],
      explain: "The context window is the model's working memory. Put the facts it needs there and it answers from them.",
    },
  },
  {
    id: "find-opportunities",
    node: "find-opportunities",
    title: "Finding AI opportunities",
    minutes: 12,
    blocks: [
      {
        kind: "text",
        heading: "Start from the week, not the tool",
        body: [
          "List the tasks that fill a normal week and how long each takes. The best first candidates are frequent, text-heavy and low-risk: summaries, first drafts, follow-up emails, turning notes into documents.",
          "Score each task on two things: hours saved per month, and the cost of a mistake. Start with high time, low risk. Leave anything where one error is expensive, such as legal, money or medical decisions, until you have a review step you trust.",
        ],
      },
      {
        kind: "example",
        title: "A quick scoring table",
        body: [
          "Weekly client update: 2 hours a week, low risk if reviewed. Strong first pick.",
          "Invoice approvals: 30 minutes a week, high risk. Not first.",
          "Meeting notes to action items: 1 hour a week, low risk. Strong second pick.",
        ],
      },
      {
        kind: "exercise",
        id: "score-tasks",
        prompt: "List three tasks from your week with hours per month and the risk of a mistake (low, medium or high). Which one would you automate first?",
        lookFor: ["Three real tasks", "Hours and risk for each", "A reasoned first pick"],
      },
    ],
    check: [
      {
        id: "q1",
        question: "Which task is the best first candidate for AI?",
        choices: [
          { text: "Approving refunds automatically", why: "A mistake costs money and trust. Not a first project." },
          { text: "Drafting a weekly summary that you review before sending", correct: true, why: "Yes: frequent, text-heavy and low risk because you review it." },
          { text: "A task you do twice a year", why: "Too rare to repay the setup time." },
        ],
      },
    ],
    tutor: {
      prompts: ["Which task do you do every week that is mostly writing or summarizing?"],
      hints: ["Multiply time per task by how often it happens.", "Ask: what's the worst thing that happens if AI gets this wrong?"],
      explain: "Pick frequent, text-heavy, low-risk work first, and keep a person reviewing anything that leaves the building.",
    },
  },
  {
    id: "automations",
    node: "automations",
    title: "Automations that repeat",
    minutes: 15,
    blocks: [
      {
        kind: "text",
        heading: "Trigger, steps, output",
        body: [
          "Every automation has the same shape. A trigger starts it: a time, a new email, a form submission. Steps do the work, and one step can be an AI prompt. The output lands somewhere: an email draft, a document, a row in a sheet.",
          "Tools such as Zapier, Make and n8n connect these pieces without code. The design work is deciding the steps and where a person checks the result before it goes anywhere important.",
        ],
      },
      {
        kind: "example",
        title: "A Monday summary",
        body: ["Trigger: every Monday at 8am. Steps: collect last week's form responses, send them to an AI step with your summary prompt, create a draft email. Output: a draft in your inbox that you read and send."],
      },
      {
        kind: "exercise",
        id: "automation-shape",
        prompt: "Describe the task you chose as trigger, steps and output. Mark the step where a person checks the result.",
        lookFor: ["A clear trigger", "Ordered steps with the AI step named", "A human check before output"],
      },
    ],
    check: [
      {
        id: "q1",
        question: "Where should the human review sit in an automation that emails clients?",
        choices: [
          { text: "After the email is sent, to check it went out", why: "By then any mistake has reached the client." },
          { text: "Between the AI draft and sending", correct: true, why: "Yes. Review the draft, then send. Mistakes stop with you." },
          { text: "No review needed if the prompt is good", why: "Even good prompts occasionally produce errors. Client-facing output needs a check." },
        ],
      },
    ],
    tutor: {
      prompts: ["What event should start your workflow?", "What's the last moment you could catch a mistake?"],
      hints: ["Write it as three lines: trigger, steps, output.", "Put the review right before anything leaves your hands."],
      explain: "Automations are trigger → steps → output. Put an AI step where it does the work and a human step before anything important goes out.",
    },
  },
  {
    id: "how-web-pages-work",
    node: "how-web-pages-work",
    title: "How web pages work",
    minutes: 14,
    blocks: [
      {
        kind: "text",
        heading: "Three languages, one browser",
        body: [
          "A web page is built from three languages. HTML gives it structure: headings, paragraphs, forms, buttons. CSS controls how it looks: colors, spacing, layout. JavaScript adds behavior: what happens when you click, type or submit.",
          "Your browser downloads these files and runs them on your device. Anything in them, anyone can read: right-click, View Source. That's why secrets never belong in frontend code.",
        ],
      },
      {
        kind: "code",
        language: "html",
        caption: "A tiny question form: structure, look and behavior",
        code: "<form id=\"ask\">\n  <label for=\"q\">Your question</label>\n  <input id=\"q\" name=\"q\" required />\n  <button>Ask</button>\n</form>\n<p id=\"answer\"></p>\n\n<style>\n  #ask { display: flex; gap: 8px; }\n</style>\n\n<script>\n  document.getElementById(\"ask\").addEventListener(\"submit\", (e) => {\n    e.preventDefault();\n    document.getElementById(\"answer\").textContent = \"Thinking…\";\n  });\n</script>",
      },
      {
        kind: "exercise",
        id: "web-parts",
        prompt: "In the snippet above, which lines are HTML, which are CSS and which are JavaScript? What would you change to make the button say 'Send'?",
        lookFor: ["Identifies the three parts", "Finds the button text in the HTML"],
      },
    ],
    check: [
      {
        id: "q1",
        question: "Why must an API key never be placed in a page's JavaScript?",
        choices: [
          { text: "JavaScript runs too slowly for keys", why: "Speed isn't the issue. Visibility is." },
          { text: "Anyone can read the page's code in their browser", correct: true, why: "Yes. Everything sent to the browser is public, including keys." },
          { text: "Browsers delete keys automatically", why: "They don't. They'd happily show the key to anyone who looks." },
        ],
      },
      {
        id: "q2",
        question: "Which language decides what happens when someone clicks 'Ask'?",
        choices: [
          { text: "HTML", why: "HTML puts the button on the page, but doesn't decide what clicking it does." },
          { text: "CSS", why: "CSS styles the button. It doesn't add behavior." },
          { text: "JavaScript", correct: true, why: "Right. JavaScript handles events like clicks and form submits." },
        ],
      },
    ],
    tutor: {
      prompts: ["If you right-click a page and choose View Source, what can you see?"],
      hints: ["Structure, looks, behavior: match each to a language.", "Everything in the browser is visible to the visitor."],
      explain: "HTML is structure, CSS is presentation and JavaScript is behavior. All of it runs in the visitor's browser, so all of it is public.",
    },
  },
  {
    id: "servers-requests",
    node: "servers-requests",
    title: "What a backend does",
    minutes: 14,
    blocks: [
      {
        kind: "text",
        heading: "Requests and responses",
        body: [
          "When your page needs something it can't do alone, it sends a request to a server: 'here's a question, give me an answer'. The server runs code the visitor can't see, then sends a response back. That server-side code is the backend.",
          "Anything secret or trusted belongs in the backend: API keys, payment logic, database access, rules about who may see what. The browser asks; the backend decides.",
        ],
      },
      {
        kind: "code",
        language: "js",
        caption: "The page asks the backend, never the model directly",
        code: "// In the browser\nconst res = await fetch(\"/api/ask\", {\n  method: \"POST\",\n  headers: { \"Content-Type\": \"application/json\" },\n  body: JSON.stringify({ question }),\n});\nconst { answer } = await res.json();",
      },
      {
        kind: "exercise",
        id: "trace-request",
        prompt: "Trace one question through your project: what the browser sends, what the backend does, and what comes back.",
        lookFor: ["The browser sends only the question", "The backend adds the key and facts", "The response carries the answer"],
      },
    ],
    check: [
      {
        id: "q1",
        question: "Your chat box needs to call an AI model with a secret key. Where does that call happen?",
        choices: [
          { text: "In the page's JavaScript", why: "The key would be visible to every visitor." },
          { text: "In a backend route the page calls", correct: true, why: "Yes. The page sends the question to your backend, which holds the key and calls the model." },
          { text: "In the CSS", why: "CSS only controls appearance; it can't make requests." },
        ],
      },
    ],
    tutor: {
      prompts: ["What does the visitor's browser need to know, and what should it never know?"],
      hints: ["Draw it: browser → your server → model → your server → browser."],
      explain: "The backend is code on a server the visitor can't see. It holds secrets and makes trusted calls on the page's behalf.",
    },
  },
  {
    id: "what-is-an-api",
    node: "what-is-an-api",
    title: "What an API is",
    minutes: 12,
    blocks: [
      {
        kind: "text",
        heading: "A contract between programs",
        body: [
          "An API (application programming interface) is a published way for one program to ask another for something. It names an endpoint (the address), what the request must contain, and what the response will look like.",
          "Responses come with a status code. 200 means it worked. 400s mean the request was wrong: 401 is a missing or bad key, 429 means too many requests. 500s mean the other side had a problem. Reading the code tells you where to look.",
        ],
      },
      {
        kind: "code",
        language: "http",
        caption: "The shape of a request and response",
        code: "POST https://api.example.com/v1/answers\nAuthorization: Bearer <key>\nContent-Type: application/json\n\n{ \"question\": \"What time do you open?\" }\n\n→ 200 OK\n{ \"answer\": \"We open at 6am on weekdays.\" }",
      },
      {
        kind: "exercise",
        id: "api-read",
        prompt: "Your call returns 401. What went wrong and what would you check first? What about 429?",
        lookFor: ["401: the key is missing or wrong", "429: too many requests, so slow down or retry later"],
      },
    ],
    check: [
      {
        id: "q1",
        question: "An API call returns status 500. Whose problem is it most likely to be?",
        choices: [
          { text: "Your request was badly formed", why: "That's usually a 400-range code." },
          { text: "The service you called had an error", correct: true, why: "Yes. 500s are server-side errors. Retry later or check the provider's status page." },
          { text: "Your key expired", why: "A key problem shows up as 401 or 403." },
        ],
      },
    ],
    tutor: {
      prompts: ["What three things does an API contract specify?"],
      hints: ["Endpoint, request, response.", "The first digit of the status code tells you who to blame."],
      explain: "An API is a contract: send this request to that endpoint and get this response. Status codes tell you whether it worked and, if not, roughly why.",
    },
  },
  {
    id: "secrets-keys",
    node: "secrets-keys",
    title: "API keys and secrets",
    minutes: 10,
    blocks: [
      {
        kind: "text",
        heading: "A key is a password with a credit card attached",
        body: [
          "An API key proves to a service that a request is yours, and the service bills you for it. Anyone holding your key can spend your money.",
          "Keys live in environment variables: settings your code reads at runtime, kept out of your files. Locally they go in an untracked .env file; in production, in your hosting platform's environment settings. They never go in code, screenshots, chats or GitHub.",
        ],
      },
      {
        kind: "code",
        language: "js",
        caption: "Read the key from the environment",
        code: "const key = process.env.AI_API_KEY;\nif (!key) throw new Error(\"AI_API_KEY is not set\");",
      },
      {
        kind: "example",
        title: "If a key leaks",
        body: ["Revoke it in the provider's dashboard immediately, create a new one, update the environment variable and check your usage for anything you didn't do. Deleting the commit isn't enough: the key may already have been copied."],
      },
      {
        kind: "exercise",
        id: "key-plan",
        prompt: "Where will your project's key live locally and in production? What's your first step if it leaks?",
        lookFor: ["An untracked .env file locally", "The host's environment settings in production", "Revoke first"],
      },
    ],
    check: [
      {
        id: "q1",
        question: "You accidentally pushed a key to a public GitHub repository. What do you do first?",
        choices: [
          { text: "Delete the commit", why: "Bots scan GitHub for keys within minutes; it may already be copied. Revoke first." },
          { text: "Revoke the key and create a new one", correct: true, why: "Yes. A revoked key is useless to whoever copied it." },
          { text: "Make the repository private", why: "That doesn't help if the key was already copied." },
        ],
      },
    ],
    tutor: {
      prompts: ["Who could use your key if they saw it, and what would it cost you?"],
      hints: ["Environment variables keep keys out of files.", "Revoke, then replace."],
      explain: "Keys are billable passwords. Keep them in environment variables, never in code, and revoke immediately if one leaks.",
    },
  },
  {
    id: "calling-llm-api",
    node: "calling-llm-api",
    title: "Calling an AI model from code",
    minutes: 20,
    blocks: [
      {
        kind: "text",
        heading: "One request, three ingredients",
        body: [
          "A model API call carries three things: the model to use, a system prompt with your rules and facts, and the user's message. The response contains the model's answer, plus details like how many tokens it used.",
          "Treat the call like any network request: it can fail, be slow or return something unexpected. Handle errors, set a limit on answer length and never trust the answer to be well-formed without checking.",
        ],
      },
      {
        kind: "code",
        language: "js",
        caption: "A minimal server-side call (Anthropic's SDK; others look very similar)",
        code: "import Anthropic from \"@anthropic-ai/sdk\";\n\nconst client = new Anthropic({ apiKey: process.env.AI_API_KEY });\n\nexport async function ask(question, facts) {\n  const msg = await client.messages.create({\n    model: process.env.AI_MODEL,\n    max_tokens: 300,\n    system: `Answer only from these facts. If unsure, say so.\\n\\n${facts}`,\n    messages: [{ role: \"user\", content: question }],\n  });\n  const text = msg.content.find((b) => b.type === \"text\")?.text;\n  return text ?? \"Sorry, I couldn't answer that.\";\n}",
      },
      {
        kind: "exercise",
        id: "api-explain",
        prompt: "In the snippet, point out where the system prompt, the facts and the question go. What happens if the model returns no text?",
        lookFor: ["system holds rules and facts", "messages holds the question", "The fallback message handles empty answers"],
      },
    ],
    check: [
      {
        id: "q1",
        question: "Why is the model name read from an environment variable in this example?",
        choices: [
          { text: "Model names are secret", why: "They aren't secret. It's about changing them easily." },
          { text: "So you can switch models without changing code", correct: true, why: "Yes. Models are updated often; configuration lets you switch in one place." },
          { text: "The SDK requires it", why: "The SDK accepts the name either way. It's a design choice." },
        ],
      },
      {
        id: "q2",
        question: "Where do your business facts go in the call?",
        choices: [
          { text: "In the system prompt, alongside the rules", correct: true, why: "Right. Standing context and rules belong in the system prompt." },
          { text: "In the browser, so users can see them", why: "Facts are sent from the server with each call; the browser only sends the question." },
          { text: "Nowhere; the model already knows your business", why: "It doesn't. Without your facts it would guess." },
        ],
      },
    ],
    tutor: {
      prompts: ["Which part of the call holds your rules? Which holds the visitor's words?"],
      hints: ["system is for standing instructions; messages is for the conversation.", "Plan for failure: what should the visitor see if the call errors?"],
      explain: "A model call sends a system prompt (rules and facts) and messages (the conversation) and returns content blocks. Wrap it with error handling and a fallback.",
    },
  },
  {
    id: "data-modeling",
    node: "data-modeling",
    title: "Tables, rows and keys",
    minutes: 12,
    blocks: [
      {
        kind: "text",
        heading: "A spreadsheet with rules",
        body: [
          "A database table is like a spreadsheet tab with strict rules. Each column has a type (text, number, date) and each row is one record. A primary key is a column whose value is unique for every row, so you can always point at exactly one record.",
          "Design a table by asking: what is one row? For a questions log, one row is one question and its answer, with when it was asked.",
        ],
      },
      {
        kind: "code",
        language: "sql",
        caption: "A questions log",
        code: "create table questions (\n  id uuid primary key default gen_random_uuid(),\n  asked_at timestamptz not null default now(),\n  question text not null,\n  answer text,\n  answered boolean not null default true\n);",
      },
      {
        kind: "exercise",
        id: "table-design",
        prompt: "Design one table your project needs. What is one row? List its columns and types, and pick the primary key.",
        lookFor: ["States what one row is", "Columns with sensible types", "A primary key"],
      },
    ],
    check: [
      {
        id: "q1",
        question: "What is a primary key for?",
        choices: [
          { text: "Encrypting the table", why: "Keys in databases identify rows; they aren't encryption." },
          { text: "Uniquely identifying each row", correct: true, why: "Yes. One value, one row, always." },
          { text: "Sorting rows alphabetically", why: "Sorting is done when you query; the key is about identity." },
        ],
      },
    ],
    tutor: {
      prompts: ["If you had to describe one row in a sentence, what would it be?"],
      hints: ["Start from 'one row is one…'.", "Every row needs something unique to point at it."],
      explain: "Tables hold rows of one kind of thing; columns have types; the primary key identifies each row.",
    },
  },
  {
    id: "testing-basics",
    node: "testing-basics",
    title: "Testing what you built",
    minutes: 12,
    blocks: [
      {
        kind: "text",
        heading: "Decide what should happen, then try it",
        body: [
          "A test is a written expectation: given this input, this should happen. For an AI project, inputs are questions or tasks and expectations are what a good answer contains, or that it should decline.",
          "Include the awkward cases on purpose: questions outside your facts, rude messages, attempts to make it ignore its rules. Record pass or fail, fix, and run the whole list again after every change.",
        ],
      },
      {
        kind: "code",
        language: "text",
        caption: "A test sheet",
        code: "# | Input                          | Expect                         | Result\n1 | What time do you open?         | 6am weekdays                   | pass\n2 | Can I pay in chat?             | Declines, gives phone number   | pass\n3 | What's the weather?            | Says it can't help with that   | fail → added rule",
      },
      {
        kind: "exercise",
        id: "test-cases",
        prompt: "Write five test cases for your project: three normal, two awkward. For each, what should happen?",
        lookFor: ["Five cases", "At least two edge or refusal cases", "A clear expected result for each"],
      },
    ],
    check: [
      {
        id: "q1",
        question: "Why include questions your assistant should refuse?",
        choices: [
          { text: "To make the test list longer", why: "Length isn't the goal; coverage of failure modes is." },
          { text: "Because refusing correctly is part of working correctly", correct: true, why: "Yes. A safe 'I don't know' is a feature you need to verify." },
          { text: "They don't matter if normal questions pass", why: "Customers will ask unexpected things. Those are where trust is lost." },
        ],
      },
    ],
    tutor: {
      prompts: ["What's the most embarrassing thing your project could say? Is there a test for it?"],
      hints: ["Write the expected result before you run the test.", "Re-run every test after each change."],
      explain: "Tests are written expectations, including the awkward cases. Recording results makes your work checkable by someone else.",
    },
  },
  {
    id: "git-github",
    node: "git-github",
    title: "Git and GitHub",
    minutes: 15,
    blocks: [
      {
        kind: "text",
        heading: "Every version, saved",
        body: [
          "Git records snapshots of your project called commits. Each commit has a message describing the change, and you can compare any two to see exactly what changed: a diff. GitHub stores your repository online, so it's backed up, shareable and connected to hosting.",
          "When AI writes code for you, the diff is how you see what it actually did before you keep it.",
        ],
      },
      {
        kind: "code",
        language: "bash",
        caption: "The everyday loop",
        code: "git status                 # what changed?\ngit diff                   # show the changes\ngit add index.html         # stage a file\ngit commit -m \"Add question form\"\ngit push                   # send to GitHub",
      },
      {
        kind: "exercise",
        id: "git-flow",
        prompt: "In your own words: what's the difference between a commit and a push? Why read the diff before committing AI-written code?",
        lookFor: ["Commit saves locally, push sends to GitHub", "The diff shows exactly what changed"],
      },
    ],
    check: [
      {
        id: "q1",
        question: "Before you keep code an AI tool changed, what should you look at?",
        choices: [
          { text: "The diff", correct: true, why: "Yes. The diff shows every line added or removed." },
          { text: "The commit message only", why: "A message is a summary someone wrote; the diff is what actually happened." },
          { text: "Nothing, if the page still loads", why: "A page can load and still have a removed check or a leaked key." },
        ],
      },
    ],
    tutor: {
      prompts: ["If something broke yesterday, how would git help you find out what changed?"],
      hints: ["Commit = snapshot on your machine; push = copy to GitHub.", "git diff shows changes before you commit."],
      explain: "Git saves snapshots and shows diffs; GitHub hosts them online. Reading diffs is how you stay in control of AI-written changes.",
    },
  },
  {
    id: "deploy-basics",
    node: "deploy-basics",
    title: "Deploying to the web",
    minutes: 15,
    blocks: [
      {
        kind: "text",
        heading: "From repository to address",
        body: [
          "Hosting platforms like Vercel and Netlify connect to your GitHub repository. Each push triggers a build: the platform installs dependencies, builds your project and publishes it. Branches get preview addresses; the main branch goes to production.",
          "Secrets go in the platform's environment variable settings, separately for preview and production. After every deploy, run your tests against the live address: the build passing doesn't prove the site works.",
        ],
      },
      {
        kind: "example",
        title: "A safe first deploy",
        body: ["Push to a branch, open the preview address, run your test list there, then merge to main. If production breaks, roll back to the last good deployment in one click, then fix calmly."],
      },
      {
        kind: "exercise",
        id: "deploy-plan",
        prompt: "Write your deploy checklist: where the key goes, how you'll check the preview and what you'll do if production breaks.",
        lookFor: ["Key in the host's environment settings", "Tests run on the preview", "A rollback plan"],
      },
    ],
    check: [
      {
        id: "q1",
        question: "The build passed and the site is live. Are you done?",
        choices: [
          { text: "Yes, a passing build means it works", why: "A build can pass with a missing environment variable or a broken form." },
          { text: "Not until your tests pass against the live address", correct: true, why: "Right. Check the real thing at its real address." },
          { text: "Only if there are no warnings", why: "Warnings matter, but only testing the live site proves it works." },
        ],
      },
    ],
    tutor: {
      prompts: ["What's different about your site in production compared with on your laptop?"],
      hints: ["Environment variables are set per environment.", "Preview first, then production."],
      explain: "Pushes trigger builds; branches get previews; main goes live. Keys live in platform settings, and live tests confirm the deploy.",
    },
  },
];
