import Button from '@components/button';
const ButtonCorner = (options = {}) => {
    const button = Button('btn-circle btn-corner z-depth-1' + (options.className ? ' ' + options.className : ''), options);
    button.tabIndex = -1;
    return button;
};
export default ButtonCorner;
