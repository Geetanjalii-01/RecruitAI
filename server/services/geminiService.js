const { GoogleGenerativeAI } = require("@google/generative-ai");
const User = require('../models/User');
const { decrypt } = require('../utils/encryption');

const getGeminiModel = async (userId, modelName) => {
    let apiKey = process.env.GEMINI_API_KEY;

    if (userId) {
        const user = await User.findById(userId).select('geminiApiKey');
        const encryptedKey = user?.geminiApiKey;
        if (encryptedKey?.iv && encryptedKey.content) {
            apiKey = decrypt(encryptedKey);
        }
    }

    if (!apiKey) {
        const error = new Error('No Gemini API key is configured for this account or the server.');
        error.code = 'GEMINI_API_KEY_MISSING';
        throw error;
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    return genAI.getGenerativeModel({ model: modelName });
};

const getPrompt = () => `
You are an expert ATS resume parser. Extract the following information from the resume and return it as strictly valid JSON.
IMPORTANT: Return ONLY the JSON object. Do not add markdown formatting (\`\`\`), code blocks, or any conversational text.

Fields to extract:
1. "is_resume": Set to true only if the document itself is a resume/CV containing professional profile information. Set to false for identity documents (including Aadhaar cards), certificates, and unrelated documents. Do not treat a person's name or contact details alone as resume information.
2. "name": Candidate's full name.
3. "email": Candidate's email.
4. "skills": Array of objects, each containing:
   - "tag": Normalized canonical name of the skill (e.g., lowercased, standard spelling: "react", "docker", "python", "kubernetes", "communication"). Do NOT leave variations like "ReactJS" or "react.js"; resolve them to "react".
   - "category": Categorize into one of: "Language", "Framework", "Tool", "Practice", "Soft-Skill".
5. "years_experience": Total years of experience (integer).
6. "education_degree": Inferred highest degree level achieved. Must be strictly one of: "PhD", "Masters", "Bachelors", "Associate", "None".
7. "education_field": Inferred primary field of study (e.g. "Computer Science", "Finance", "Biology"). Return empty string if none.
8. "skills_evidence": Array of objects showing verifiable evidence for the extracted skills:
   - "tag": Must match one of the tags from the "skills" array.
   - "quote": A direct quote or short context snippet from the resume proving this skill (e.g., "Led a team of 4 engineers using React to build...", "Wrote automated tests in Python..."). Focus on major tools/languages or soft-skills.
9. "summary": A professional 3-sentence summary of the candidate.
10. "is_keyword_stuffed": Set to true if the resume contains a long list/wall of 40+ disconnected skills without supporting text or career details.
`;

const parseResumeWithGemini = async (resumeTextOrBuffer, isBuffer = false, userId) => {
    try {
        const model = await getGeminiModel(userId, "gemini-3.5-flash-lite");
        const prompt = getPrompt();
        let result;
        if (isBuffer) {
            result = await model.generateContent([
                {
                    inlineData: {
                        data: resumeTextOrBuffer.toString('base64'),
                        mimeType: 'application/pdf'
                    }
                },
                prompt
            ]);
        } else {
            result = await model.generateContent(
                prompt + `\n\nResume Text:\n${resumeTextOrBuffer.substring(0, 15000)}`
            );
        }

        const response = await result.response;
        const text = response.text();

        let cleanText = text.replace(/```json/g, '').replace(/```/g, '');

        const firstBrace = cleanText.indexOf('{');
        const lastBrace  = cleanText.lastIndexOf('}');

        if (firstBrace !== -1 && lastBrace !== -1) {
            cleanText = cleanText.substring(firstBrace, lastBrace + 1);
        } else {
            throw new Error("No JSON object found in Gemini response");
        }

        const parsed = JSON.parse(cleanText);

        if (parsed.skills && Array.isArray(parsed.skills)) {
            parsed.skills.forEach(s => {
                if (s.tag) s.tag = s.tag.toLowerCase().trim();
            });
        }
        if (parsed.skills_evidence && Array.isArray(parsed.skills_evidence)) {
            parsed.skills_evidence.forEach(se => {
                if (se.tag) se.tag = se.tag.toLowerCase().trim();
            });
        }

        return parsed;

    } catch (error) {
        if (error.code === 'GEMINI_API_KEY_MISSING') {
            throw error;
        }
        console.error("Resume parsing failed:", error);
        throw new Error("Failed to parse resume with AI: " + error.message);
    }
};

const getSkillsWithEmbeddings = async (skills, userId) => {
    if (!skills || skills.length === 0) {
        return [];
    }
    const model = await getGeminiModel(userId, "gemini-embedding-001");
    const promises = (skills || []).map(async (skill) => {
        try {
            const trimmed = skill.toLowerCase().trim();
            const result = await model.embedContent(trimmed);
            return { tag: trimmed, embedding: result.embedding.values };
        } catch (err) {
            console.error(`Failed embedding for skill "${skill}":`, err.message);
            return { tag: skill, embedding: null };
        }
    });
    const results = await Promise.all(promises);
    return results.filter(item => item.embedding !== null);
};

module.exports = { parseResumeWithGemini, getSkillsWithEmbeddings };