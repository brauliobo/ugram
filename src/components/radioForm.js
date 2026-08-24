export default function RadioForm(radios, onChange) {
    const form = document.createElement('form');
    radios.forEach((r) => {
        const { container, input } = r;
        form.append(container);
        input.addEventListener('change', (e) => {
            if (input.checked) {
                onChange(input.value, e);
            }
        });
    });
    return form;
}
