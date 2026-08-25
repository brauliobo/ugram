import {formatFullSentTime} from '@helpers/date';
import {I18nTsx} from '@helpers/solid/i18n';
import {ButtonIconTsx} from '@components/buttonIconTsx';
import {IconTsx} from '@components/iconTsx';
import SimpleFormField from '@components/simpleFormField';
import styles from '@components/chat/suggestPostPopup/commonStyles.module.scss';
import showDatePickerPopup from '@components/popups/datePicker';
import {PUBLISH_MIN_DELAY_MINUTES} from '@components/chat/suggestPostPopup/model';
const PublishTimeField = (props) => {
    const onContainerClick = () => {
        const minTimeDate = new Date();
        minTimeDate.setMinutes(minTimeDate.getMinutes() + PUBLISH_MIN_DELAY_MINUTES);
        const minDate = new Date(minTimeDate);
        minDate.setHours(0, 0, 0, 0);
        showDatePickerPopup({
            initDate: new Date(minTimeDate),
            minDate,
            minTimeDate,
            withTime: true,
            onPick: (timestamp) => {
                props.onChange(timestamp);
            }
        });
    };
    const onCrossClick = (event) => {
        event.stopPropagation();
        props.onChange(undefined);
    };
    return (<SimpleFormField clickable withEndButtonIcon={!!props.value} onClick={onContainerClick}>
      <SimpleFormField.InputStub>
        {props.value ?
            <span>{formatFullSentTime(props.value)}</span> :
            <I18nTsx key={props.noTimeLangKey}/>}
      </SimpleFormField.InputStub>
      <SimpleFormField.Label active>
        <I18nTsx key='SuggestedPosts.PublishingTime.Label'/>
      </SimpleFormField.Label>
      <SimpleFormField.SideContent last>
        {props.value ?
            <ButtonIconTsx icon='cross' tabIndex={-1} onClick={onCrossClick}/> :
            <IconTsx class={styles.Icon} icon='down'/>}
      </SimpleFormField.SideContent>
    </SimpleFormField>);
};
export default PublishTimeField;
