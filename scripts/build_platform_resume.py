from pathlib import Path

from docx import Document
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK, WD_LINE_SPACING
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


OUT_DIR = Path("output/resume")
DOCX_PATH = OUT_DIR / "ashutosh_singh_platform_systems_resume.docx"

NAVY = RGBColor(0, 0, 0)
INK = RGBColor(0, 0, 0)
MUTED = RGBColor(45, 45, 45)
LINK = RGBColor(5, 99, 193)
RULE = "8A949E"
FONT = "Arial"


def set_cellless_bottom_border(paragraph, color=RULE, size="5", space="2"):
    p_pr = paragraph._p.get_or_add_pPr()
    p_bdr = p_pr.find(qn("w:pBdr"))
    if p_bdr is None:
        p_bdr = OxmlElement("w:pBdr")
        p_pr.append(p_bdr)
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), size)
    bottom.set(qn("w:space"), space)
    bottom.set(qn("w:color"), color)
    p_bdr.append(bottom)


def set_run_font(run, size=None, bold=None, italic=None, color=INK):
    run.font.name = FONT
    run._element.get_or_add_rPr().rFonts.set(qn("w:ascii"), FONT)
    run._element.get_or_add_rPr().rFonts.set(qn("w:hAnsi"), FONT)
    if size is not None:
        run.font.size = Pt(size)
    if bold is not None:
        run.bold = bold
    if italic is not None:
        run.italic = italic
    run.font.color.rgb = color


def add_hyperlink(paragraph, text, url):
    part = paragraph.part
    relationship_id = part.relate_to(
        url,
        "http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink",
        is_external=True,
    )
    hyperlink = OxmlElement("w:hyperlink")
    hyperlink.set(qn("r:id"), relationship_id)
    run = OxmlElement("w:r")
    run_properties = OxmlElement("w:rPr")
    color = OxmlElement("w:color")
    color.set(qn("w:val"), "0563C1")
    underline = OxmlElement("w:u")
    underline.set(qn("w:val"), "single")
    fonts = OxmlElement("w:rFonts")
    fonts.set(qn("w:ascii"), FONT)
    fonts.set(qn("w:hAnsi"), FONT)
    size = OxmlElement("w:sz")
    size.set(qn("w:val"), "20")
    run_properties.extend([fonts, color, underline, size])
    run.append(run_properties)
    text_node = OxmlElement("w:t")
    text_node.text = text
    run.append(text_node)
    hyperlink.append(run)
    paragraph._p.append(hyperlink)


def create_numbering(doc):
    numbering = doc.part.numbering_part.element
    abstract_ids = [
        int(x.get(qn("w:abstractNumId")))
        for x in numbering.findall(qn("w:abstractNum"))
    ]
    num_ids = [int(x.get(qn("w:numId"))) for x in numbering.findall(qn("w:num"))]
    abstract_id = max(abstract_ids, default=0) + 1
    num_id = max(num_ids, default=0) + 1

    abstract = OxmlElement("w:abstractNum")
    abstract.set(qn("w:abstractNumId"), str(abstract_id))
    multi = OxmlElement("w:multiLevelType")
    multi.set(qn("w:val"), "singleLevel")
    abstract.append(multi)
    level = OxmlElement("w:lvl")
    level.set(qn("w:ilvl"), "0")
    start = OxmlElement("w:start")
    start.set(qn("w:val"), "1")
    num_fmt = OxmlElement("w:numFmt")
    num_fmt.set(qn("w:val"), "bullet")
    lvl_text = OxmlElement("w:lvlText")
    lvl_text.set(qn("w:val"), "•")
    lvl_jc = OxmlElement("w:lvlJc")
    lvl_jc.set(qn("w:val"), "left")
    p_pr = OxmlElement("w:pPr")
    tabs = OxmlElement("w:tabs")
    tab = OxmlElement("w:tab")
    tab.set(qn("w:val"), "num")
    tab.set(qn("w:pos"), "360")
    tabs.append(tab)
    indent = OxmlElement("w:ind")
    indent.set(qn("w:left"), "360")
    indent.set(qn("w:hanging"), "180")
    spacing = OxmlElement("w:spacing")
    spacing.set(qn("w:before"), "0")
    spacing.set(qn("w:after"), "40")
    spacing.set(qn("w:line"), "230")
    spacing.set(qn("w:lineRule"), "auto")
    p_pr.extend([tabs, indent, spacing])
    r_pr = OxmlElement("w:rPr")
    fonts = OxmlElement("w:rFonts")
    fonts.set(qn("w:ascii"), FONT)
    fonts.set(qn("w:hAnsi"), FONT)
    r_pr.append(fonts)
    level.extend([start, num_fmt, lvl_text, lvl_jc, p_pr, r_pr])
    abstract.append(level)
    numbering.append(abstract)

    num = OxmlElement("w:num")
    num.set(qn("w:numId"), str(num_id))
    abstract_ref = OxmlElement("w:abstractNumId")
    abstract_ref.set(qn("w:val"), str(abstract_id))
    num.append(abstract_ref)
    numbering.append(num)
    return num_id


def apply_bullet(paragraph, num_id):
    p_pr = paragraph._p.get_or_add_pPr()
    num_pr = p_pr.find(qn("w:numPr"))
    if num_pr is None:
        num_pr = OxmlElement("w:numPr")
        p_pr.append(num_pr)
    ilvl = OxmlElement("w:ilvl")
    ilvl.set(qn("w:val"), "0")
    num_id_el = OxmlElement("w:numId")
    num_id_el.set(qn("w:val"), str(num_id))
    num_pr.extend([ilvl, num_id_el])


def add_section(doc, text):
    p = doc.add_paragraph(style="Section Heading")
    p.add_run(text.upper())
    set_cellless_bottom_border(p)
    return p


def add_bullet(doc, num_id, segments):
    p = doc.add_paragraph(style="Resume Bullet")
    apply_bullet(p, num_id)
    for text, bold in segments:
        r = p.add_run(text)
        set_run_font(r, size=10.25, bold=bold)
    return p


def add_company(doc, company, location, role, dates):
    p = doc.add_paragraph(style="Company")
    r = p.add_run(company)
    set_run_font(r, size=11, bold=True, color=NAVY)
    r = p.add_run(f" | {location}")
    set_run_font(r, size=10.15, italic=True, color=MUTED)
    p = doc.add_paragraph(style="Role")
    r = p.add_run(role)
    set_run_font(r, size=10.5, bold=True)
    r = p.add_run(f" | {dates}")
    set_run_font(r, size=10.15, italic=True, color=MUTED)


def add_skill_line(doc, label, value):
    p = doc.add_paragraph(style="Skill Line")
    r = p.add_run(f"{label}: ")
    set_run_font(r, size=10.15, bold=True, color=NAVY)
    r = p.add_run(value)
    set_run_font(r, size=10.15)


def add_earlier(doc, company, role, dates, text):
    p = doc.add_paragraph(style="Earlier")
    r = p.add_run(company)
    set_run_font(r, size=10.3, bold=True, color=NAVY)
    r = p.add_run(f" - {role} | {dates}")
    set_run_font(r, size=10.2, bold=True)
    r = p.add_run(f"\n{text}")
    set_run_font(r, size=10.15)


def build_document():
    doc = Document()
    section = doc.sections[0]
    section.page_width = Inches(8.5)
    section.page_height = Inches(11)
    section.top_margin = Inches(0.55)
    section.bottom_margin = Inches(0.55)
    section.left_margin = Inches(0.65)
    section.right_margin = Inches(0.65)
    section.header_distance = Inches(0.25)
    section.footer_distance = Inches(0.27)

    normal = doc.styles["Normal"]
    normal.font.name = FONT
    normal._element.rPr.rFonts.set(qn("w:ascii"), FONT)
    normal._element.rPr.rFonts.set(qn("w:hAnsi"), FONT)
    normal.font.size = Pt(10.25)
    normal.font.color.rgb = INK
    normal.paragraph_format.space_after = Pt(2.5)
    normal.paragraph_format.line_spacing = 1.04

    styles = doc.styles
    for name in ["Section Heading", "Company", "Role", "Resume Bullet", "Skill Line", "Earlier"]:
        if name not in styles:
            styles.add_style(name, WD_STYLE_TYPE.PARAGRAPH)

    style = styles["Section Heading"]
    style.font.name = FONT
    style.font.size = Pt(11.1)
    style.font.bold = True
    style.font.color.rgb = NAVY
    style.paragraph_format.space_before = Pt(7)
    style.paragraph_format.space_after = Pt(4)
    style.paragraph_format.left_indent = Inches(0)
    style.paragraph_format.right_indent = Inches(0)
    style.paragraph_format.first_line_indent = Inches(0)
    style.paragraph_format.keep_with_next = True

    style = styles["Company"]
    style.paragraph_format.space_before = Pt(5)
    style.paragraph_format.space_after = Pt(0)
    style.paragraph_format.keep_with_next = True

    style = styles["Role"]
    style.paragraph_format.space_before = Pt(0)
    style.paragraph_format.space_after = Pt(2)
    style.paragraph_format.keep_with_next = True

    style = styles["Resume Bullet"]
    style.paragraph_format.left_indent = Inches(0.25)
    style.paragraph_format.first_line_indent = Inches(-0.125)
    style.paragraph_format.space_before = Pt(0)
    style.paragraph_format.space_after = Pt(2.5)
    style.paragraph_format.line_spacing = 1.02

    style = styles["Skill Line"]
    style.paragraph_format.space_before = Pt(0)
    style.paragraph_format.space_after = Pt(1.5)
    style.paragraph_format.line_spacing = 1.02

    style = styles["Earlier"]
    style.paragraph_format.space_before = Pt(3)
    style.paragraph_format.space_after = Pt(2)
    style.paragraph_format.line_spacing = 1.03

    num_id = create_numbering(doc)

    # Resume masthead: a compact named override of the memo masthead pattern.
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_after = Pt(1)
    r = p.add_run("ASHUTOSH SINGH")
    set_run_font(r, size=21, bold=True, color=NAVY)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_after = Pt(2)
    r = p.add_run("STAFF / PRINCIPAL ENGINEER")
    set_run_font(r, size=10.2, bold=True, color=INK)
    r = p.add_run("  |  PLATFORM ARCHITECTURE  |  DISTRIBUTED SYSTEMS & SYSTEM DESIGN")
    set_run_font(r, size=10.2, bold=True, color=NAVY)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_after = Pt(5)
    for text in ["Pune, India | +91 9503999217 | ashu.singh212@gmail.com | "]:
        r = p.add_run(text)
        set_run_font(r, size=9.8)
    add_hyperlink(p, "Portfolio", "https://erashu212.vercel.app")
    r = p.add_run(" | ")
    set_run_font(r, size=9.8)
    add_hyperlink(p, "Rigour", "https://rigour.run")
    r = p.add_run(" | ")
    set_run_font(r, size=9.8)
    add_hyperlink(p, "LinkedIn", "http://linkedin.com/in/erashu212")

    add_section(doc, "Professional Profile")
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(3)
    r = p.add_run(
        "Staff-plus engineer with 13+ years designing and scaling platform products, distributed systems, "
        "developer tooling, and enterprise applications from 0-to-1 through production. Leads architecture "
        "across service boundaries, identity, data, reliability, and delivery while remaining hands-on in "
        "backend and full-stack implementation. Integrates AI/ML as one capability within broader products and "
        "platforms. Impact includes $500K+ annual savings, 99.9% uptime, 85% faster deployments, 65% higher "
        "messaging throughput, 200+ concurrent agent sessions, and 1,000+ concurrent execution workloads."
    )
    set_run_font(r, size=10.25)

    add_section(doc, "Architecture & Engineering Strengths")
    add_skill_line(
        doc,
        "Platform & System Architecture",
        "multi-tenant platforms, scalable system design, service boundaries, API and contract design, "
        "event-driven architecture, microservices, zero-trust integration, platform modernisation",
    )
    add_skill_line(
        doc,
        "Distributed Systems & Reliability",
        "concurrency, caching, messaging, workflow orchestration, observability, production SLAs, "
        "auto-recovery, performance and cost optimisation",
    )
    add_skill_line(
        doc,
        "Cloud, Data & Delivery",
        "GCP, AWS, Kubernetes, Terraform, PostgreSQL, Redis, Pub/Sub, BigQuery, Cloud Run, "
        "Compute Engine, gRPC, CI/CD, release engineering",
    )
    add_skill_line(
        doc,
        "Product & AI Systems",
        "developer platforms, enterprise SaaS, analytics, autonomous agents, LLM evaluation, "
        "RAG, reinforcement learning platforms, LangGraph, Model Context Protocol",
    )
    add_skill_line(
        doc,
        "Technical Leadership",
        "architecture strategy, cross-functional execution, greenfield delivery, migration planning, "
        "engineering standards, mentoring, stakeholder alignment",
    )
    add_skill_line(
        doc,
        "Languages & Frameworks",
        "Python, TypeScript, Node.js, .NET, React, Angular, JavaScript, SQL, REST APIs, FastAPI",
    )

    add_section(doc, "Professional Experience")
    add_company(
        doc,
        "TURING",
        "Remote, India",
        "Staff Engineer, Platform Architecture & Distributed Systems",
        "Jul 2025 - Present",
    )
    add_bullet(
        doc,
        num_id,
        [
            (
                "Own architecture and technical execution for a multi-tenant platform ecosystem spanning 15+ "
                "services, identity, task operations, partner integrations, evaluation, training, and analytics workloads.",
                False,
            )
        ],
    )
    add_bullet(
        doc,
        num_id,
        [
            ("Central Task Platform (GCP migration): ", True),
            (
                "Led the platform migration connecting AGI-OS, Prism, identity, and trainer workflows; designed a "
                "Terraform-managed dev/preprod/prod foundation, Workload Identity Federation for 6+ repository "
                "pipelines, Keycloak realm automation, GKE, Cloud SQL, Pub/Sub, Firebase, SRE dashboards, and a "
                "zero-downtime staged cutover.",
                False,
            ),
        ],
    )
    add_bullet(
        doc,
        num_id,
        [
            ("Workbench integration platform: ", True),
            (
                "Architected a typed, capability-gated host/guest protocol and Task Pane SDK for partner applications, "
                "providing zero-trust iframe isolation while centralising authentication and platform capabilities in "
                "the host shell.",
                False,
            ),
        ],
    )
    add_bullet(
        doc,
        num_id,
        [
            ("Distributed workspace runtime (OSWorld++): ", True),
            (
                "Designed multi-VM orchestration for 200+ concurrent agent sessions at <250ms inter-agent latency; "
                "introduced Redis single-flight caching that cut evaluation cost 67% ($25K to $8.4K per run, $500K+ "
                "annual savings) and a 3-tier recovery model that sustained 99.9% uptime.",
                False,
            ),
        ],
    )
    add_bullet(
        doc,
        num_id,
        [
            ("Cloud execution platform (CARE): ", True),
            (
                "Designed GCP microservices for 1,000+ concurrent RL episodes; reduced runtime from 60s to <15s through "
                "dependency caching and parallel builds with >80% cache hit rate; isolated execution using Cloud Build "
                "and Cloud Run Jobs with deterministic verification.",
                False,
            ),
        ],
    )
    add_bullet(
        doc,
        num_id,
        [
            ("Evaluation and analytics platform (Atlas): ", True),
            (
                "Built a multi-service benchmarking system with a four-pillar scoring engine, real-time WebSocket "
                "streaming, model routing, FastAPI, Pub/Sub, Firestore, BigQuery, and vector-based taxonomy search; "
                "delivered a production demo in under two months.",
                False,
            ),
        ],
    )

    add_company(
        doc,
        "ICE MORTGAGE TECHNOLOGY",
        "Atlanta, USA",
        "Staff Engineer",
        "Aug 2024 - Jun 2025",
    )
    add_bullet(
        doc,
        num_id,
        [
            (
                "Led platform modernisation for the enterprise Encompass mortgage origination product across a "
                "12-engineer cross-functional team, translating business and reliability goals into system architecture "
                "and incremental delivery.",
                False,
            )
        ],
    )
    add_bullet(
        doc,
        num_id,
        [
            (
                "Accelerated deployment cycles 85% through CI/CD and release engineering; improved mission-critical "
                "messaging throughput 65% and scalability 48% through a zero-downtime cloud migration.",
                False,
            )
        ],
    )
    add_bullet(
        doc,
        num_id,
        [
            (
                "Built analytics and document-processing capabilities that improved data accuracy 35%, reduced manual "
                "review time 60%, and gave operations real-time visibility into loan pipelines.",
                False,
            )
        ],
    )
    add_bullet(
        doc,
        num_id,
        [
            (
                "Introduced ML risk assessment with 92% accuracy and an LLM-assisted support workflow, establishing "
                "evaluation practices for safely integrating intelligent features into the core platform.",
                False,
            )
        ],
    )

    add_company(
        doc,
        "ICE MORTGAGE TECHNOLOGY",
        "Pune, India",
        "Staff Software Engineer",
        "Feb 2022 - Aug 2024",
    )
    add_bullet(
        doc,
        num_id,
        [
            (
                "Designed platform capabilities for real-time mortgage data and analytics, improving prediction accuracy "
                "40%+ and overall system efficiency 37%.",
                False,
            )
        ],
    )
    add_bullet(
        doc,
        num_id,
        [
            ("Micro UI Simulator: ", True),
            (
                "Built an internal developer platform for isolated micro-frontend testing without full deployment, "
                "reducing test cycles 40% and increasing pre-release confidence.",
                False,
            ),
        ],
    )
    add_bullet(
        doc,
        num_id,
        [
            (
                "Drove adoption of microservices and system-design patterns across Encompass, maintained compliance "
                "documentation for 30+ concurrent projects, and mentored engineers on architecture and delivery.",
                False,
            )
        ],
    )

    add_company(
        doc,
        "ICE MORTGAGE TECHNOLOGY",
        "Pune, India",
        "Senior Software Engineer",
        "Sep 2020 - Feb 2022",
    )
    add_bullet(
        doc,
        num_id,
        [
            (
                "Delivered 30+ initiatives across the Encompass platform, improving team productivity 28%; built the "
                "first Micro UI Simulator that later became a shared testing capability and reduced cycles 40%.",
                False,
            )
        ],
    )

    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_before = Pt(0)
    spacer.paragraph_format.space_after = Pt(0)
    spacer.paragraph_format.line_spacing = Pt(3)
    spacer.add_run(" ")
    add_section(doc, "Earlier Experience")
    add_earlier(
        doc,
        "Xoriant",
        "Technical Lead (Consulting), embedded at ICE Mortgage Technology",
        "2017 - 2020",
        "Built AWS data and backend platforms using Lambda, EC2, S3, SQS, RDS, Kinesis, Redshift, Terraform, "
        "Python, Node.js, and .NET; improved processing efficiency 30%, established data governance across 5+ teams, "
        "and received Innovation and Titan awards. Converted to an ICE full-time hire in Sep 2020.",
    )
    add_earlier(
        doc,
        "Globant",
        "Senior Software Engineer",
        "2015 - 2017",
        "Built performance-focused frontend and backend systems using Angular, TypeScript, Node.js, and REST APIs.",
    )
    add_earlier(
        doc,
        "Tavisca Solutions",
        "Software Engineer",
        "2015",
        "Built REST APIs and full-stack applications using Node.js, Angular, TypeScript, and the MEAN stack.",
    )
    add_earlier(
        doc,
        "Aloha Technology",
        "Senior Software Engineer",
        "2013 - 2015",
        "Built web products using PHP, MySQL, Angular, React, and JavaScript.",
    )
    add_earlier(
        doc,
        "Freelance / Self-Employed",
        "Contingent Worker",
        "2012 - 2013",
        "Delivered frontend web applications using HTML, CSS, JavaScript, and Angular.",
    )

    add_section(doc, "Selected Products & Open Source")
    add_company(doc, "RIGOUR", "Open Source | rigour.run", "Creator", "Production")
    add_bullet(
        doc,
        num_id,
        [
            (
                "Created a deterministic code-quality platform for human- and AI-generated code with 20,000+ global "
                "installs, 19 quality and security gates, and 44 semantic releases across core, CLI, and MCP packages.",
                False,
            )
        ],
    )
    add_bullet(
        doc,
        num_id,
        [
            (
                "Designed Fix Packet v2, a structured diagnostics contract that enables tools and coding agents to "
                "self-correct; delivered MCP integrations adopted across Claude, Cursor, and VS Code communities.",
                False,
            )
        ],
    )

    add_company(
        doc,
        "RIGOVO",
        "Rigour Labs | rigovo.com",
        "Founder & Lead Engineer",
        "Production",
    )
    add_bullet(
        doc,
        num_id,
        [
            (
                "Built an end-to-end technical hiring platform spanning real-time voice interviews, 15-signal identity "
                "and behaviour verification, evidence reporting, billing, enterprise SSO, and GDPR-compliant encrypted "
                "data pipelines; generated 6,824 signal events across 82 beta sessions.",
                False,
            )
        ],
    )
    add_bullet(
        doc,
        num_id,
        [
            (
                "Integrated LiveKit, AWS Rekognition, face-api.js, Gemini, Stripe, and WorkOS behind product-oriented "
                "service boundaries, producing hire/no-hire evidence and job-success predictions with confidence intervals.",
                False,
            )
        ],
    )

    add_section(doc, "Education & Certification")
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(1)
    r = p.add_run("B.Tech, Computer Science")
    set_run_font(r, size=10.25, bold=True, color=NAVY)
    r = p.add_run(" - Raj Kumar Goel Institute of Technology, Ghaziabad")
    set_run_font(r, size=10.25)
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(0)
    r = p.add_run("AWS Certified Solutions Architect - Associate")
    set_run_font(r, size=10.25, bold=True, color=NAVY)
    r = p.add_run(" - 2022")
    set_run_font(r, size=10.25)

    footer = section.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = footer.add_run("Ashutosh Singh | Platform Architecture & Distributed Systems")
    set_run_font(run, size=8.5, color=MUTED)

    core_properties = doc.core_properties
    core_properties.title = "Ashutosh Singh - Platform Architecture and Distributed Systems Resume"
    core_properties.subject = "Staff and Principal Software Engineer resume"
    core_properties.author = "Ashutosh Singh"
    core_properties.keywords = (
        "platform architecture, distributed systems, system design, staff engineer, principal engineer, "
        "backend systems, cloud platforms, technical leadership"
    )

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    doc.save(DOCX_PATH)
    print(DOCX_PATH)


if __name__ == "__main__":
    build_document()
