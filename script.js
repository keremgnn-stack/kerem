document.addEventListener('DOMContentLoaded', () => {
    // Elements
    const dropZone = document.getElementById('drop-zone');
    const fileInput = document.getElementById('file-input');
    const settingsArea = document.getElementById('settings-area');
    const resultArea = document.getElementById('result-area');
    const fileNameDisplay = document.getElementById('file-name');
    const fileSizeDisplay = document.getElementById('file-size');
    const convertBtn = document.getElementById('convert-btn');
    const resetBtn = document.getElementById('reset-btn');
    const formatSelect = document.getElementById('format-select');

    let currentFile = null;

    // --- Drag & Drop Handling ---
    dropZone.addEventListener('click', () => fileInput.click());

    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('drag-over');
    });

    dropZone.addEventListener('dragleave', () => {
        dropZone.classList.remove('drag-over');
    });

    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('drag-over');
        if (e.dataTransfer.files.length) {
            handleFile(e.dataTransfer.files[0]);
        }
    });

    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length) {
            handleFile(e.target.files[0]);
        }
    });

    // --- Core Logic ---
    function handleFile(file) {
        currentFile = file;
        fileNameDisplay.textContent = file.name;
        fileSizeDisplay.textContent = formatBytes(file.size);

        // Show settings, hide drop zone
        dropZone.classList.add('hidden');
        settingsArea.classList.remove('hidden');
        resultArea.classList.add('hidden');

        updateFormatOptions(file.type, file.name);
    }

    function formatBytes(bytes, decimals = 2) {
        if (!+bytes) return '0 Bytes';
        const k = 1024;
        const dm = decimals < 0 ? 0 : decimals;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
    }

    function updateFormatOptions(mimeType, fileName) {
        // Reset options
        const options = formatSelect.options;
        for (let i = 0; i < options.length; i++) {
            options[i].hidden = false;
        }

        const extension = fileName.split('.').pop().toLowerCase();

        // Helper booleans
        const isImage = mimeType.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp'].includes(extension);
        const isPdf = mimeType === 'application/pdf' || extension === 'pdf';
        const isWord = mimeType.includes('word') || mimeType.includes('document') || extension === 'docx';

        // Logic
        if (isImage) {
            Array.from(options).forEach(opt => {
                if (opt.value === 'txt') opt.hidden = true;
            });
            formatSelect.value = 'png';
        } else if (isPdf) {
            Array.from(options).forEach(opt => {
                if (opt.value === 'pdf' || opt.value === 'txt') opt.hidden = true;
            });
            formatSelect.value = 'png';
        } else if (isWord) {
            // Text and PDF available
            Array.from(options).forEach(opt => {
                if (opt.value !== 'txt' && opt.value !== 'pdf') opt.hidden = true;
            });
            formatSelect.value = 'pdf'; // Default to PDF as it's more requested
        }
    }

    // --- UI Interactions ---
    resetBtn.addEventListener('click', () => {
        currentFile = null;
        fileInput.value = '';
        settingsArea.classList.add('hidden');
        resultArea.classList.add('hidden');
        dropZone.classList.remove('hidden');
    });

    convertBtn.addEventListener('click', async () => {
        if (!currentFile) return;

        setLoading(true);

        try {
            const targetFormat = formatSelect.value;
            let resultUrl = null;
            let resultName = `converted_${currentFile.name.split('.')[0]}.${targetFormat}`;

            // Robust type checking using extension if mime-type is vague
            const extension = currentFile.name.split('.').pop().toLowerCase();
            const isImage = currentFile.type.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp'].includes(extension);
            const isPdf = currentFile.type === 'application/pdf' || extension === 'pdf';
            const isWord = currentFile.type.includes('word') || currentFile.type.includes('document') || extension === 'docx';

            console.log('File detected as:', { name: currentFile.name, type: currentFile.type, extension, isImage, isPdf, isWord });

            if (isImage) {
                if (targetFormat === 'pdf') {
                    resultUrl = await convertImageToPDF(currentFile);
                    resultName = resultName.replace(`.${targetFormat}`, '.pdf');
                } else {
                    resultUrl = await convertImageToImage(currentFile, targetFormat);
                }
            } else if (isPdf) {
                if (targetFormat === 'txt') {
                    alert('PDF\'ten Metne dönüştürme henüz desteklenmiyor. Lütfen Resme dönüştürmeyi deneyin.');
                    setLoading(false);
                    return;
                }
                resultUrl = await convertPdfToImage(currentFile, targetFormat);
                resultName = resultName.replace('.pdf', `.${targetFormat}`);
            } else if (isWord) {
                if (targetFormat === 'txt') {
                    const result = await convertDocxToText(currentFile);
                    downloadBlob(result, resultName + '.txt');
                    showSuccess();
                    setLoading(false);
                    return;
                } else if (targetFormat === 'pdf') {
                    // New: Basic Docx -> Text -> PDF
                    resultUrl = await convertDocxToPdf(currentFile);
                    resultName = resultName.replace(`.${targetFormat}`, '.pdf');
                } else {
                    alert('Word dosyaları için sadece PDF ve Metin (TXT) dönüşümü desteklenmektedir.');
                    setLoading(false);
                    return;
                }
            } else {
                throw new Error('Dosya türü desteklenmiyor veya tanınamadı: ' + currentFile.type);
            }

            if (resultUrl) {
                showSuccess(resultUrl, resultName);
            }

        } catch (error) {
            console.error(error);
            alert('Hata Detayı: ' + (error.message || error));
        } finally {
            setLoading(false);
        }
    });

    // --- Conversion Strategies ---

    async function convertImageToImage(file, format) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (event) => {
                const img = new Image();
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    canvas.width = img.width;
                    canvas.height = img.height;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0);

                    // Quality 0.8 for Jpeg/Webp
                    const mimeType = `image/${format === 'jpg' ? 'jpeg' : format}`;
                    const dataUrl = canvas.toDataURL(mimeType, 0.9);
                    resolve(dataUrl);
                };
                img.onerror = reject;
                img.src = event.target.result;
            };
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    }

    async function convertDocxToText(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (event) => {
                const arrayBuffer = event.target.result;
                mammoth.extractRawText({ arrayBuffer: arrayBuffer })
                    .then(result => {
                        const blob = new Blob([result.value], { type: "text/plain" });
                        resolve(blob);
                    })
                    .catch(reject);
            };
            reader.readAsArrayBuffer(file);
        });
    }

    async function convertDocxToPdf(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (event) => {
                const arrayBuffer = event.target.result;
                mammoth.extractRawText({ arrayBuffer: arrayBuffer })
                    .then(result => {
                        const text = result.value || "";
                        const { jsPDF } = window.jspdf;
                        const doc = new jsPDF();

                        // Add text to PDF with wrapping
                        const pageWidth = doc.internal.pageSize.getWidth();
                        const margin = 10;
                        const maxLineWidth = pageWidth - (margin * 2);

                        doc.setFontSize(11);
                        const splitText = doc.splitTextToSize(text, maxLineWidth);

                        // Handle pagination if text is long
                        let y = 10;
                        const pageHeight = doc.internal.pageSize.getHeight();

                        splitText.forEach(line => {
                            if (y > pageHeight - 10) {
                                doc.addPage();
                                y = 10;
                            }
                            doc.text(line, margin, y);
                            y += 7; // Line height
                        });

                        const pdfBlob = doc.output('blob');
                        resolve(URL.createObjectURL(pdfBlob));
                    })
                    .catch(reject);
            };
            reader.readAsArrayBuffer(file);
        });
    }

    // Note: PDF generation needs jspdf global
    async function convertImageToPDF(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (event) => {
                const img = new Image();
                img.onload = () => {
                    const { jsPDF } = window.jspdf;
                    // Orientation based on image dimensions
                    const orientation = img.width > img.height ? 'l' : 'p';
                    const doc = new jsPDF(orientation, 'px', [img.width, img.height]);
                    doc.addImage(img, 'JPEG', 0, 0, img.width, img.height);
                    const pdfBlob = doc.output('blob');
                    resolve(URL.createObjectURL(pdfBlob));
                };
                img.src = event.target.result;
            };
            reader.readAsDataURL(file);
        });
    }

    async function convertPdfToImage(file, format) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = async (event) => {
                try {
                    const typedarray = new Uint8Array(event.target.result);
                    const pdf = await pdfjsLib.getDocument(typedarray).promise;
                    const page = await pdf.getPage(1); // Get first page

                    const viewport = page.getViewport({ scale: 1.5 }); // 1.5x scale for better quality
                    const canvas = document.createElement('canvas');
                    const context = canvas.getContext('2d');
                    canvas.height = viewport.height;
                    canvas.width = viewport.width;

                    await page.render({ canvasContext: context, viewport: viewport }).promise;

                    const mimeType = `image/${format === 'jpg' ? 'jpeg' : format}`;
                    resolve(canvas.toDataURL(mimeType));
                } catch (e) {
                    reject(e);
                }
            };
            reader.readAsArrayBuffer(file);
        });
    }

    // --- Helpers ---

    function setLoading(isLoading) {
        if (isLoading) {
            convertBtn.disabled = true;
            convertBtn.innerHTML = '<span class="material-icons-round spin">sync</span> Dönüştürülüyor...';
        } else {
            convertBtn.disabled = false;
            convertBtn.innerHTML = '<span class="material-icons-round">bolt</span> Dönüştür';
        }
    }

    function showSuccess(url, filename) {
        settingsArea.classList.add('hidden');
        resultArea.classList.remove('hidden');

        const previewContainer = document.getElementById('preview-container');
        previewContainer.innerHTML = '';

        if (url) {
            // For PDF/Text we might not show image preview nicely, but for Images we do
            if (filename.endsWith('pdf')) {
                previewContainer.innerHTML = '<div style="padding:20px; color:white;">PDF Ready</div>';
            } else if (filename.endsWith('txt')) {
                previewContainer.innerHTML = '<div style="padding:20px; color:white;">Text File Ready</div>';
            } else {
                const img = document.createElement('img');
                img.src = url;
                previewContainer.appendChild(img);
            }

            const downloadBtn = document.getElementById('download-btn');
            // Remove old listener to avoid duplicates (rough fix)
            const newBtn = downloadBtn.cloneNode(true);
            downloadBtn.parentNode.replaceChild(newBtn, downloadBtn);

            newBtn.addEventListener('click', () => {
                const a = document.createElement('a');
                a.href = url;
                a.download = filename;
                a.click();
            });
        }
    }

    function downloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        showSuccess(url, filename);
    }

});
