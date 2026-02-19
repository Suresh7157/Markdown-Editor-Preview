class MarkdownEditor {
    constructor() {
        this.editor = document.getElementById('editor');
        this.preview = document.getElementById('preview');
        this.wordCount = document.getElementById('wordCount');
        this.charCount = document.getElementById('charCount');
        this.lineCount = document.getElementById('lineCount');
        this.lineNumbers = document.getElementById('lineNumbers');
        
        this.isResizing = false;
        this.debounceTimer = null;
        this.fontSize = 14;
        this.syntaxHighlight = false;
        this.animationsEnabled = true;
        
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.loadFromStorage();
        this.updatePreview();
        this.updateStats();
        this.updateLineNumbers();
        this.setupResizer();
    }

    setupEventListeners() {
        // Editor input with debounced preview update
        this.editor.addEventListener('input', () => {
            this.updateStats();
            this.updateLineNumbers();
            this.autoSave();
            this.debouncePreview();
            this.addTypingEffect();
        });

        // Scroll sync for line numbers
        this.editor.addEventListener('scroll', () => {
            this.lineNumbers.scrollTop = this.editor.scrollTop;
            this.syncScroll();
        });

        // Keyboard shortcuts
        this.editor.addEventListener('keydown', (e) => this.handleKeyboardShortcuts(e));

        // Toolbar buttons
        document.querySelectorAll('.toolbar-btn').forEach(btn => {
            btn.addEventListener('click', () => this.handleToolbarAction(btn.dataset.action));
        });

        // Font controls
        document.getElementById('fontIncrease').addEventListener('click', () => this.changeFontSize(2));
        document.getElementById('fontDecrease').addEventListener('click', () => this.changeFontSize(-2));
        document.getElementById('fontFamily').addEventListener('change', (e) => this.changeFontFamily(e.target.value));

        // Feature toggles
        document.getElementById('syntaxToggle').addEventListener('click', () => this.toggleSyntaxHighlight());
        document.getElementById('animationToggle').addEventListener('click', () => this.toggleAnimations());
        document.getElementById('themeToggle').addEventListener('click', () => this.toggleTheme());

        // Export buttons
        document.getElementById('exportMd').addEventListener('click', () => this.exportMarkdown());
        document.getElementById('exportHtml').addEventListener('click', () => this.exportHtml());

        // Fullscreen toggle
        document.getElementById('fullscreenBtn').addEventListener('click', () => this.toggleFullscreen());

        // Copy preview
        document.getElementById('copyPreview').addEventListener('click', () => this.copyPreview());
    }

    debouncePreview() {
        clearTimeout(this.debounceTimer);
        this.debounceTimer = setTimeout(() => this.updatePreview(), 150);
    }

    updatePreview() {
        const markdown = this.editor.value;
        const html = this.parseMarkdown(markdown);
        this.preview.innerHTML = html;
        this.addCopyButtonsToCodeBlocks();
    }

    parseMarkdown(markdown) {
        let html = markdown;

        // Escape HTML
        html = html.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

        // Headers
        html = html.replace(/^### (.*$)/gm, '<h3>$1</h3>');
        html = html.replace(/^## (.*$)/gm, '<h2>$1</h2>');
        html = html.replace(/^# (.*$)/gm, '<h1>$1</h1>');

        // Bold and Italic
        html = html.replace(/\*\*\*(.*?)\*\*\*/g, '<strong><em>$1</em></strong>');
        html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
        html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');

        // Code blocks
        html = html.replace(/```([\s\S]*?)```/g, '<div class="code-block-container"><pre><code>$1</code></pre></div>');
        
        // Inline code
        html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

        // Links
        html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank">$1</a>');

        // Images
        html = html.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1">');

        // Lists
        html = html.replace(/^\* (.+)$/gm, '<li>$1</li>');
        html = html.replace(/^(\d+)\. (.+)$/gm, '<li>$2</li>');
        html = html.replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>');
        html = html.replace(/(<li>.*<\/li>)/s, (match) => {
            if (match.includes('<li>')) {
                const isOrdered = /^\d+\./.test(markdown.split('\n').find(line => line.trim().startsWith('1.')));
                return isOrdered ? `<ol>${match}</ol>` : `<ul>${match}</ul>`;
            }
            return match;
        });

        // Blockquotes
        html = html.replace(/^> (.+)$/gm, '<blockquote>$1</blockquote>');

        // Horizontal rule
        html = html.replace(/^---$/gm, '<hr>');

        // Tables
        html = this.parseTable(html);

        // Paragraphs
        html = html.split('\n\n').map(paragraph => {
            paragraph = paragraph.trim();
            if (paragraph && !paragraph.startsWith('<')) {
                return `<p>${paragraph}</p>`;
            }
            return paragraph;
        }).join('\n\n');

        return html;
    }

    parseTable(html) {
        const lines = html.split('\n');
        let inTable = false;
        let tableHtml = '';
        let result = [];

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i].trim();
            
            if (line.includes('|') && !inTable) {
                // Start of table
                inTable = true;
                tableHtml = '<table>';
                const headers = line.split('|').map(h => h.trim()).filter(h => h);
                tableHtml += '<thead><tr>';
                headers.forEach(header => {
                    tableHtml += `<th>${header}</th>`;
                });
                tableHtml += '</tr></thead><tbody>';
            } else if (line.includes('|') && inTable && !line.includes('---')) {
                // Table row
                const cells = line.split('|').map(c => c.trim()).filter(c => c);
                tableHtml += '<tr>';
                cells.forEach(cell => {
                    tableHtml += `<td>${cell}</td>`;
                });
                tableHtml += '</tr>';
            } else if (inTable && (!line.includes('|') || line.includes('---'))) {
                // End of table or separator line
                if (line.includes('---')) continue;
                tableHtml += '</tbody></table>';
                result.push(tableHtml);
                inTable = false;
                tableHtml = '';
                if (line) result.push(line);
            } else {
                if (inTable) {
                    tableHtml += '</tbody></table>';
                    result.push(tableHtml);
                    inTable = false;
                    tableHtml = '';
                }
                result.push(line);
            }
        }

        if (inTable) {
            tableHtml += '</tbody></table>';
            result.push(tableHtml);
        }

        return result.join('\n');
    }

    addCopyButtonsToCodeBlocks() {
        document.querySelectorAll('.code-block-container').forEach(container => {
            if (!container.querySelector('.copy-code-btn')) {
                const button = document.createElement('button');
                button.className = 'copy-code-btn';
                button.textContent = 'Copy';
                button.onclick = () => this.copyCodeBlock(container);
                container.appendChild(button);
            }
        });
    }

    copyCodeBlock(container) {
        const code = container.querySelector('code').textContent;
        navigator.clipboard.writeText(code).then(() => {
            const btn = container.querySelector('.copy-code-btn');
            btn.textContent = 'Copied!';
            setTimeout(() => btn.textContent = 'Copy', 2000);
        });
    }

    handleKeyboardShortcuts(e) {
        if (e.ctrlKey || e.metaKey) {
            switch (e.key) {
                case 'b':
                    e.preventDefault();
                    this.wrapSelection('**', '**');
                    break;
                case 'i':
                    e.preventDefault();
                    this.wrapSelection('*', '*');
                    break;
                case 's':
                    e.preventDefault();
                    this.autoSave();
                    break;
            }
        }
    }

    handleToolbarAction(action) {
        switch (action) {
            case 'bold':
                this.wrapSelection('**', '**');
                break;
            case 'italic':
                this.wrapSelection('*', '*');
                break;
            case 'heading':
                this.insertAtLineStart('# ');
                break;
            case 'code':
                this.wrapSelection('`', '`');
                break;
            case 'link':
                this.insertText('[Link Text](https://example.com)');
                break;
            case 'image':
                this.insertText('![Alt Text](image-url.jpg)');
                break;
            case 'list':
                this.insertAtLineStart('- ');
                break;
            case 'quote':
                this.insertAtLineStart('> ');
                break;
            case 'table':
                this.insertTable();
                break;
        }
        this.editor.focus();
    }

    wrapSelection(before, after) {
        const start = this.editor.selectionStart;
        const end = this.editor.selectionEnd;
        const selectedText = this.editor.value.substring(start, end);
        const replacement = before + selectedText + after;
        
        this.editor.setRangeText(replacement, start, end, 'select');
        this.updatePreview();
    }

    insertAtLineStart(prefix) {
        const start = this.editor.selectionStart;
        const value = this.editor.value;
        const lineStart = value.lastIndexOf('\n', start - 1) + 1;
        
        this.editor.setRangeText(prefix, lineStart, lineStart);
        this.editor.selectionStart = this.editor.selectionEnd = lineStart + prefix.length;
        this.updatePreview();
    }

    insertText(text) {
        const start = this.editor.selectionStart;
        this.editor.setRangeText(text, start, start);
        this.editor.selectionStart = this.editor.selectionEnd = start + text.length;
        this.updatePreview();
    }

    insertTable() {
        const table = `| Header 1 | Header 2 | Header 3 |
|----------|----------|----------|
| Cell 1   | Cell 2   | Cell 3   |
| Cell 4   | Cell 5   | Cell 6   |`;
        this.insertText(table);
    }

    updateStats() {
        const text = this.editor.value;
        const words = text.trim() ? text.trim().split(/\s+/).length : 0;
        const chars = text.length;
        const lines = text.split('\n').length;
        
        this.wordCount.textContent = `${words} words`;
        this.charCount.textContent = `${chars} chars`;
        this.lineCount.textContent = `${lines} lines`;
    }

    updateLineNumbers() {
        const lines = this.editor.value.split('\n').length;
        const lineNumbersHtml = Array.from({ length: lines }, (_, i) => i + 1).join('\n');
        this.lineNumbers.textContent = lineNumbersHtml;
    }

    changeFontSize(delta) {
        this.fontSize = Math.max(10, Math.min(24, this.fontSize + delta));
        this.editor.style.fontSize = `${this.fontSize}px`;
        this.lineNumbers.style.fontSize = `${this.fontSize}px`;
        localStorage.setItem('fontSize', this.fontSize);
    }

    changeFontFamily(family) {
        this.editor.style.fontFamily = `'${family}', monospace`;
        this.lineNumbers.style.fontFamily = `'${family}', monospace`;
        localStorage.setItem('fontFamily', family);
    }

    toggleSyntaxHighlight() {
        this.syntaxHighlight = !this.syntaxHighlight;
        this.editor.classList.toggle('syntax-highlight', this.syntaxHighlight);
        localStorage.setItem('syntaxHighlight', this.syntaxHighlight);
        
        const btn = document.getElementById('syntaxToggle');
        btn.style.backgroundColor = this.syntaxHighlight ? 'var(--accent-color)' : 'var(--bg-tertiary)';
        btn.style.color = this.syntaxHighlight ? 'white' : 'var(--text-secondary)';
    }

    toggleAnimations() {
        this.animationsEnabled = !this.animationsEnabled;
        document.documentElement.setAttribute('data-animations', this.animationsEnabled ? 'on' : 'off');
        localStorage.setItem('animations', this.animationsEnabled);
        
        const btn = document.getElementById('animationToggle');
        btn.style.backgroundColor = this.animationsEnabled ? 'var(--success-color)' : 'var(--bg-tertiary)';
        btn.style.color = this.animationsEnabled ? 'white' : 'var(--text-secondary)';
    }

    addTypingEffect() {
        // Removed excessive animation
    }

    syncScroll() {
        const editorScrollPercent = this.editor.scrollTop / (this.editor.scrollHeight - this.editor.clientHeight);
        const previewScrollTop = editorScrollPercent * (this.preview.scrollHeight - this.preview.clientHeight);
        this.preview.scrollTop = previewScrollTop;
    }

    setupResizer() {
        const resizer = document.getElementById('resizer');
        const editorPanel = document.querySelector('.editor-panel');
        const previewPanel = document.querySelector('.preview-panel');

        resizer.addEventListener('mousedown', (e) => {
            this.isResizing = true;
            document.addEventListener('mousemove', this.handleResize.bind(this));
            document.addEventListener('mouseup', () => {
                this.isResizing = false;
                resizer.classList.remove('resizing');
                document.removeEventListener('mousemove', this.handleResize);
            });
            resizer.classList.add('resizing');
        });
    }

    handleResize(e) {
        if (!this.isResizing) return;
        
        const container = document.querySelector('.editor-container');
        const containerRect = container.getBoundingClientRect();
        const percentage = ((e.clientX - containerRect.left) / containerRect.width) * 100;
        
        if (percentage > 20 && percentage < 80) {
            document.querySelector('.editor-panel').style.flex = `0 0 ${percentage}%`;
            document.querySelector('.preview-panel').style.flex = `0 0 ${100 - percentage}%`;
        }
    }

    toggleTheme() {
        const currentTheme = document.documentElement.getAttribute('data-theme');
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
        
        document.documentElement.setAttribute('data-theme', newTheme);
        localStorage.setItem('theme', newTheme);
        
        const themeIcon = document.querySelector('.theme-icon');
        themeIcon.textContent = newTheme === 'dark' ? '☀️' : '🌙';
    }

    toggleFullscreen() {
        const app = document.querySelector('.app');
        app.classList.toggle('fullscreen');
        
        const btn = document.getElementById('fullscreenBtn');
        btn.querySelector('span').textContent = app.classList.contains('fullscreen') ? '⛶' : '⛶';
    }

    autoSave() {
        localStorage.setItem('markdown-content', this.editor.value);
    }

    loadFromStorage() {
        const savedContent = localStorage.getItem('markdown-content');
        const savedTheme = localStorage.getItem('theme') || 'light';
        const savedFontSize = localStorage.getItem('fontSize') || 14;
        const savedFontFamily = localStorage.getItem('fontFamily') || 'JetBrains Mono';
        const savedSyntax = localStorage.getItem('syntaxHighlight') === 'true';
        const savedAnimations = localStorage.getItem('animations') !== 'false';
        
        if (savedContent) {
            this.editor.value = savedContent;
        }
        
        this.fontSize = parseInt(savedFontSize);
        this.editor.style.fontSize = `${this.fontSize}px`;
        this.lineNumbers.style.fontSize = `${this.fontSize}px`;
        
        this.editor.style.fontFamily = `'${savedFontFamily}', monospace`;
        this.lineNumbers.style.fontFamily = `'${savedFontFamily}', monospace`;
        document.getElementById('fontFamily').value = savedFontFamily;
        
        this.syntaxHighlight = savedSyntax;
        this.editor.classList.toggle('syntax-highlight', savedSyntax);
        
        this.animationsEnabled = savedAnimations;
        document.documentElement.setAttribute('data-animations', savedAnimations ? 'on' : 'off');
        
        // Set button states
        const syntaxBtn = document.getElementById('syntaxToggle');
        syntaxBtn.style.backgroundColor = savedSyntax ? 'var(--accent-color)' : 'var(--bg-tertiary)';
        syntaxBtn.style.color = savedSyntax ? 'white' : 'var(--text-secondary)';
        
        const animBtn = document.getElementById('animationToggle');
        animBtn.style.backgroundColor = savedAnimations ? 'var(--success-color)' : 'var(--bg-tertiary)';
        animBtn.style.color = savedAnimations ? 'white' : 'var(--text-secondary)';
        
        document.documentElement.setAttribute('data-theme', savedTheme);
        const themeIcon = document.querySelector('.theme-icon');
        themeIcon.textContent = savedTheme === 'dark' ? '☀️' : '🌙';
    }

    exportMarkdown() {
        const content = this.editor.value;
        const blob = new Blob([content], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'document.md';
        a.click();
        URL.revokeObjectURL(url);
    }

    exportHtml() {
        const html = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Exported Document</title>
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; max-width: 800px; margin: 0 auto; padding: 2rem; line-height: 1.6; }
        h1, h2, h3, h4, h5, h6 { margin-top: 2rem; margin-bottom: 1rem; }
        code { background: #f4f4f4; padding: 0.2rem 0.4rem; border-radius: 3px; }
        pre { background: #f4f4f4; padding: 1rem; border-radius: 6px; overflow-x: auto; }
        blockquote { border-left: 4px solid #ddd; padding-left: 1rem; margin: 1rem 0; color: #666; }
        table { border-collapse: collapse; width: 100%; margin: 1rem 0; }
        th, td { border: 1px solid #ddd; padding: 0.75rem; text-align: left; }
        th { background-color: #f4f4f4; }
    </style>
</head>
<body>
${this.preview.innerHTML}
</body>
</html>`;
        
        const blob = new Blob([html], { type: 'text/html' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'document.html';
        a.click();
        URL.revokeObjectURL(url);
    }

    copyPreview() {
        const html = this.preview.innerHTML;
        navigator.clipboard.writeText(html).then(() => {
            const btn = document.getElementById('copyPreview');
            const originalText = btn.textContent;
            btn.textContent = 'Copied!';
            setTimeout(() => btn.textContent = originalText, 2000);
        });
    }
}

// Initialize the editor when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new MarkdownEditor();
});