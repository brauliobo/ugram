import { setDirection } from '@helpers/dom/setInnerHTML';
export default class DivAndCaption {
    constructor(className, fill) {
        this.className = className;
        this.fill = fill;
        this.container = document.createElement('div');
        this.container.className = className;
        this.border = document.createElement('div');
        this.border.classList.add(className + '-border');
        this.content = document.createElement('div');
        this.content.classList.add(className + '-content');
        this.title = document.createElement('div');
        this.title.classList.add(className + '-title');
        setDirection(this.title);
        this.subtitle = document.createElement('div');
        this.subtitle.classList.add(className + '-subtitle');
        setDirection(this.subtitle);
        this.content.append(this.title, this.subtitle);
        this.container.append(this.border, this.content);
    }
}
