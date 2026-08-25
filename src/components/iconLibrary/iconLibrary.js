import Icons from '@/icons';
import Icon from '@components/icon';
import styles from '@components/iconLibrary/iconLibrary.module.scss';

const icons = Object.keys(Icons);

export default function IconLibrary() {
  let selected = '';
  let copied = false;
  let timeout;
  const popup = document.createElement('div');
  popup.className = styles.Popup;
  const name = document.createElement('div');
  name.className = styles.Name;
  const scrollable = document.createElement('div');
  scrollable.className = styles.Scrollable;
  const grid = document.createElement('div');
  grid.className = styles.Grid;
  const updateName = () => {
    name.textContent = selected || 'none';
    if(copied) name.append(' - Copied!');
  };
  const select = (icon) => {
    selected = icon;
    copied = false;
    clearTimeout(timeout);
    updateName();
  };
  const copy = (icon) => {
    navigator.clipboard.writeText(icon).then(() => {
      selected = icon;
      copied = true;
      updateName();
      clearTimeout(timeout);
      timeout = setTimeout(() => {
        copied = false;
        updateName();
      }, 2000);
    });
  };
  icons.forEach((iconName) => {
    const item = Icon(iconName, styles.Icon);
    item.addEventListener('mouseenter', () => select(iconName));
    item.addEventListener('click', () => copy(iconName));
    grid.append(item);
  });
  scrollable.append(grid);
  popup.append(name, scrollable);
  updateName();
  popup.dispose = () => clearTimeout(timeout);
  return popup;
}
