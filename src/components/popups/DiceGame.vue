<script setup>
import {computed, onMounted, ref, toRaw} from 'vue';
import backend from '@backend';
import {createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import TextField from '@/vue/common/inputs/TextField.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import {formatNanoton, parseNanotonFromDecimal} from '@helpers/number/nanoton';

const props = defineProps({
  game: {type: Object, required: true},
  options: {type: Object, required: true},
  close: {type: Function, required: true}
});
const {game} = props;
const i18n = createI18nAdapter();
const t = (key, args) => i18n.t(key, args);
const format = value => formatNanoton(value, 9, false);
const stake = ref(format(game.previous));
const balance = ref();
const error = ref(false);
const pending = ref(false);
const amount = computed(() => /^\d+(?:[.,]\d{1,9})?$/.test(stake.value) ?
  parseNanotonFromDecimal(stake.value.replace(',', '.')).toJSNumber() : 0);
const issue = computed(() => {
  if(amount.value < game.minimum || amount.value > game.maximum) {
    return t('Dice.Game.Limits', [format(game.minimum), format(game.maximum)]);
  }
  if(amount.value > balance.value) return t('Dice.Game.Low');
  return '';
});

async function roll(value) {
  pending.value = true;
  try {
    const result = await backend.messages.rollDice({round: game.round, amount: value, options: toRaw(props.options)});
    if(result?.type) error.value = true;
    else props.close();
  } catch{
    error.value = true;
  } finally {
    pending.value = false;
  }
}

onMounted(async() => {
  try {
    balance.value = (await backend.payments.getStarsStatusTon(true)).balance.amount;
  } catch{
    error.value = true;
  }
});
</script>

<template lang="pug">
.dice-game
  strong {{ t('Dice.Game.Results') }}
  .dice-returns
    span(v-for="(reward, index) in game.returns" :key="index")
      b {{ index === 6 ? '⚅⚅⚅' : '⚀⚁⚂⚃⚄⚅'[index] }}
      | ×{{ reward }}
  small {{ t('Dice.Game.Reset') }}
  span {{ t('Dice.Game.Streak', [game.streak]) }}
  span(v-if="game.playsLeft !== undefined") {{ t('Dice.Game.Remaining', [game.playsLeft]) }}
  StateBlock(v-if="error" kind="error" compact :message="t('Error.AnError')")
  StateBlock(v-else-if="balance === undefined" kind="loading" compact :message="t('Loading')")
  template(v-else-if="game.playsLeft !== 0")
    TextField(v-model="stake" inputmode="decimal" :disabled="pending" :label="t('Dice.Game.Stake')" :error="issue" :hint="t('Dice.Game.Balance', [format(balance)])")
    .dice-presets
      Button(v-for="preset in game.presets" :key="preset" variant="secondary" size="sm" :disabled="pending" @click="stake = format(preset)") {{ format(preset) }}
    Button(variant="primary" :disabled="!!issue || pending" @click="roll(amount)") {{ t('Dice.Game.Roll', [format(amount)]) }}
  Button(variant="subtle" :disabled="pending" @click="roll(0)") {{ t('Dice.Game.Free') }}
</template>

<style scoped lang="scss">
.dice-game, .dice-presets {
  display: grid;
  gap: .75rem;
}
.dice-presets { grid-template-columns: repeat(3, 1fr); }
.dice-returns {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: .25rem;
  span { text-align: center; }
  b { display: block; font-size: 1.375rem; }
}
.dice-game small { color: var(--secondary-text-color); }
</style>
