const resumeValidationError =
    'This PDF does not appear to contain a professional resume. Please upload a valid resume PDF with skills, work experience, or education.';

const hasProfessionalResumeData = (data) => {
    if (!data || typeof data !== 'object') return false;

    const skills = Array.isArray(data.skills) ? data.skills : [];
    const hasSkills = skills.some(skill => {
        const tag = typeof skill === 'string' ? skill : skill?.tag;
        return typeof tag === 'string' && tag.trim().length > 0;
    });

    const yearsExperience = Number(data.years_experience);
    const hasExperience = Number.isFinite(yearsExperience) && yearsExperience > 0;
    const hasEducation = ['PhD', 'Masters', 'Bachelors', 'Associate'].includes(data.education_degree) &&
        typeof data.education_field === 'string' &&
        data.education_field.trim().length > 0;

    return hasSkills || hasExperience || hasEducation;
};

const isValidResumeParse = (data) => {
    if (!data || data.is_resume !== true) return false;
    if (data.skills !== undefined && data.skills !== null && !Array.isArray(data.skills)) return false;
    if (
        data.years_experience !== undefined &&
        data.years_experience !== null &&
        (!Number.isFinite(Number(data.years_experience)) || Number(data.years_experience) < 0)
    ) {
        return false;
    }
    if (
        data.education_degree !== undefined &&
        data.education_degree !== null &&
        data.education_degree !== '' &&
        !['None', 'Associate', 'Bachelors', 'Masters', 'PhD'].includes(data.education_degree)
    ) {
        return false;
    }
    if (
        data.education_field !== undefined &&
        data.education_field !== null &&
        typeof data.education_field !== 'string'
    ) {
        return false;
    }
    return hasProfessionalResumeData(data);
};

module.exports = {
    resumeValidationError,
    hasProfessionalResumeData,
    isValidResumeParse
};
