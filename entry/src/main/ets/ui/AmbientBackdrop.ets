@Component
export struct AmbientBackdrop {
  @Prop dark: boolean = false;
  build() {
    Stack() {
      Column().width('100%').height('100%').linearGradient({ angle: 145,
        colors: this.dark ? [['#07101E', 0], ['#101E34', 0.55], ['#08121E', 1]] :
          [['#EAF2FC', 0], ['#F5F8FD', 0.5], ['#EDF5F8', 1]] })
      Column().width(470).height(470)
        .radialGradient({ center: ['50%', '50%'], radius: 230,
          colors: this.dark ? [['#453D6BAA', 0], ['#003D6BAA', 1]] : [['#6699C9F5', 0], ['#0099C9F5', 1]] })
        .position({ x: '20%', y: -150 })
      Column().width(390).height(390)
        .radialGradient({ center: ['50%', '50%'], radius: 190,
          colors: this.dark ? [['#283DAAAA', 0], ['#003DAAAA', 1]] : [['#3D8DDACF', 0], ['#008DDACF', 1]] })
        .position({ x: -150, y: '52%' })
    }.width('100%').height('100%').clip(true).hitTestBehavior(HitTestMode.None)
  }
}
