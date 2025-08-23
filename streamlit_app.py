import streamlit as st

st.title("📄 Resume and Job Description Matcher")

st.header("Paste Your Resume")
resume_text = st.text_area("Paste your resume here...", height=300)

st.header("Paste the Job Description")
job_description_text = st.text_area("Paste the job description here...", height=300)

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

def calculate_similarity(resume, job_description):
    """Calculates the cosine similarity between a resume and a job description."""
    if not resume or not job_description:
        return 0.0

    # Create a TfidfVectorizer
    vectorizer = TfidfVectorizer(stop_words='english')

    # Fit and transform the texts
    tfidf_matrix = vectorizer.fit_transform([resume, job_description])

    # Calculate the cosine similarity
    similarity_score = cosine_similarity(tfidf_matrix[0:1], tfidf_matrix[1:2])[0][0]

    return similarity_score

match_button = st.button("Match")

if match_button:
    similarity_score = calculate_similarity(resume_text, job_description_text)
    st.header("Match Score")
    st.write(f"The match score between your resume and the job description is: {similarity_score:.2%}")
